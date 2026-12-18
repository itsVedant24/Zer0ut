package io.zer0ut.backend.organization;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.config.JwtService;
import io.zer0ut.backend.config.TenantAuthFilter;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMembershipRepository membershipRepository;
    private final WarehouseRepository warehouseRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(
            UserRepository userRepository,
            OrganizationRepository organizationRepository,
            OrganizationMembershipRepository membershipRepository,
            WarehouseRepository warehouseRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.membershipRepository = membershipRepository;
        this.warehouseRepository = warehouseRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public record RegisterRequest(
            @NotBlank @Size(min = 2, max = 100) String name,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 128) String password,
            @NotBlank @Size(min = 2, max = 100) String organizationName
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record AuthPayload(
            String token,
            UserDto user,
            OrgDto organization,
            Role role
    ) {}

    public record UserDto(String id, String email, String name) {}
    public record OrgDto(String id, String name, String slug) {}

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<ApiResponse<AuthPayload>> register(
            @Valid @RequestBody RegisterRequest req,
            HttpServletResponse response
    ) {
        String normalizedEmail = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw ApiException.conflict("An account with this email already exists");
        }

        String baseSlug = req.organizationName().toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (baseSlug.isBlank()) baseSlug = "org";
        String slug = baseSlug + "-" + UUID.randomUUID().toString().substring(0, 4);

        Organization org = new Organization();
        org.setName(req.organizationName().trim());
        org.setSlug(slug);
        org = organizationRepository.save(org);

        User user = new User();
        user.setName(req.name().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user = userRepository.save(user);

        OrganizationMembership membership = new OrganizationMembership();
        membership.setUser(user);
        membership.setOrganization(org);
        membership.setRole(Role.ADMIN);
        membershipRepository.save(membership);

        Warehouse defaultWh = new Warehouse();
        defaultWh.setOrganizationId(org.getId());
        defaultWh.setName("Primary Warehouse");
        defaultWh.setCode("WH-MAIN");
        defaultWh.setLocation("Default");
        warehouseRepository.save(defaultWh);

        TenantPrincipal principal = new TenantPrincipal(
                user.getId(), user.getEmail(), user.getName(), org.getId(), org.getName(), Role.ADMIN);
        String token = jwtService.signToken(principal);
        setSessionCookie(response, token);

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(new AuthPayload(
                token,
                new UserDto(user.getId(), user.getEmail(), user.getName()),
                new OrgDto(org.getId(), org.getName(), org.getSlug()),
                Role.ADMIN
        )));
    }

    @PostMapping("/login")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<AuthPayload>> login(
            @Valid @RequestBody LoginRequest req,
            HttpServletResponse response
    ) {
        List<OrganizationMembership> memberships = membershipRepository
                .findAllByUserEmailWithDetails(req.email().trim().toLowerCase());
        if (memberships.isEmpty()) {
            throw ApiException.unauthorized("Invalid email or password");
        }

        OrganizationMembership m = memberships.getFirst();
        User user = m.getUser();
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("Invalid email or password");
        }

        Organization org = m.getOrganization();
        TenantPrincipal principal = new TenantPrincipal(
                user.getId(), user.getEmail(), user.getName(), org.getId(), org.getName(), m.getRole());
        String token = jwtService.signToken(principal);
        setSessionCookie(response, token);

        return ResponseEntity.ok(ApiResponse.ok(new AuthPayload(
                token,
                new UserDto(user.getId(), user.getEmail(), user.getName()),
                new OrgDto(org.getId(), org.getName(), org.getSlug()),
                m.getRole()
        )));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(HttpServletResponse response) {
        ResponseCookie cookie = ResponseCookie.from(TenantAuthFilter.SESSION_COOKIE, "")
                .httpOnly(true)
                .path("/")
                .maxAge(0)
                .sameSite("Lax")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<TenantPrincipal>> me() {
        return ResponseEntity.ok(ApiResponse.ok(TenantPrincipal.current()));
    }

    private static void setSessionCookie(HttpServletResponse response, String token) {
        ResponseCookie cookie = ResponseCookie.from(TenantAuthFilter.SESSION_COOKIE, token)
                .httpOnly(true)
                .path("/")
                .maxAge(Duration.ofDays(7))
                .sameSite("Lax")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
