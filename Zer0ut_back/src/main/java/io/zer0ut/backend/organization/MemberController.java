package io.zer0ut.backend.organization;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/members")
public class MemberController {

    private final OrganizationMembershipRepository membershipRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public MemberController(
            OrganizationMembershipRepository membershipRepository,
            OrganizationRepository organizationRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.membershipRepository = membershipRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public record MemberDto(String id, Role role, UserSummary user) {}
    public record UserSummary(String id, String name, String email) {}

    public record InviteRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 2, max = 100) String name,
            @NotNull Role role,
            @Size(min = 8, max = 128) String password
    ) {}

    public record UpdateRoleRequest(@NotNull Role role) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<MemberDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<MemberDto> members = membershipRepository.findAllByOrganizationIdWithUser(orgId).stream()
                .map(m -> new MemberDto(
                        m.getId(),
                        m.getRole(),
                        new UserSummary(m.getUser().getId(), m.getUser().getName(), m.getUser().getEmail())
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(members));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<MemberDto>> invite(@Valid @RequestBody InviteRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        String email = req.email().trim().toLowerCase();

        User user = userRepository.findByEmailIgnoreCase(email).orElseGet(() -> {
            User u = new User();
            u.setEmail(email);
            u.setName(req.name().trim());
            String rawPwd = req.password() != null ? req.password() : UUID.randomUUID().toString();
            u.setPasswordHash(passwordEncoder.encode(rawPwd));
            return userRepository.save(u);
        });

        if (membershipRepository.existsByUserIdAndOrganizationId(user.getId(), orgId)) {
            throw ApiException.conflict("User is already a member of this organization");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));

        OrganizationMembership m = new OrganizationMembership();
        m.setUser(user);
        m.setOrganization(org);
        m.setRole(req.role());
        m = membershipRepository.save(m);

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                new MemberDto(m.getId(), m.getRole(), new UserSummary(user.getId(), user.getName(), user.getEmail()))
        ));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<MemberDto>> updateRole(
            @PathVariable String id,
            @Valid @RequestBody UpdateRoleRequest req
    ) {
        TenantPrincipal principal = TenantPrincipal.current();
        OrganizationMembership m = membershipRepository.findByIdAndOrganizationId(id, principal.organizationId())
                .orElseThrow(() -> ApiException.notFound("Member not found"));

        if (m.getUser().getId().equals(principal.userId()) && req.role() != Role.ADMIN) {
            throw ApiException.badRequest("You cannot downgrade your own ADMIN role");
        }

        m.setRole(req.role());
        m = membershipRepository.save(m);
        return ResponseEntity.ok(ApiResponse.ok(
                new MemberDto(m.getId(), m.getRole(), new UserSummary(m.getUser().getId(), m.getUser().getName(), m.getUser().getEmail()))
        ));
    }
}
