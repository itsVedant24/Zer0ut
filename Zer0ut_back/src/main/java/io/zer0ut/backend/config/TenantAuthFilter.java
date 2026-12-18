package io.zer0ut.backend.config;

import io.zer0ut.backend.apikey.ApiKey;
import io.zer0ut.backend.apikey.ApiKeyService;
import io.zer0ut.backend.apikey.RateLimitService;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.organization.OrganizationMembership;
import io.zer0ut.backend.organization.OrganizationMembershipRepository;
import io.zer0ut.backend.organization.Role;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

@Component
public class TenantAuthFilter extends OncePerRequestFilter {

    public static final String SESSION_COOKIE = "zer0ut_session";

    private final JwtService jwtService;
    private final ApiKeyService apiKeyService;
    private final RateLimitService rateLimitService;
    private final OrganizationMembershipRepository membershipRepository;

    public TenantAuthFilter(
            JwtService jwtService,
            ApiKeyService apiKeyService,
            RateLimitService rateLimitService,
            OrganizationMembershipRepository membershipRepository
    ) {
        this.jwtService = jwtService;
        this.apiKeyService = apiKeyService;
        this.rateLimitService = rateLimitService;
        this.membershipRepository = membershipRepository;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String bearer = extractBearer(request);

        if (bearer != null && bearer.startsWith("z0_live_")) {
            Optional<ApiKey> keyOpt = apiKeyService.authenticateRawKey(bearer);
            if (keyOpt.isPresent()) {
                ApiKey key = keyOpt.get();
                RateLimitService.RateLimitDecision decision =
                        rateLimitService.checkAndConsume(key.getId(), key.getRateLimitPerMin());
                response.setHeader("X-RateLimit-Limit", String.valueOf(decision.limit()));
                response.setHeader("X-RateLimit-Remaining", String.valueOf(decision.remaining()));
                response.setHeader("X-RateLimit-Reset", String.valueOf(decision.resetEpochSec()));
                if (!decision.allowed()) {
                    response.setStatus(429);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"success\":false,\"error\":{\"code\":\"RATE_LIMITED\",\"message\":\"API key rate limit exceeded\"}}");
                    return;
                }
                TenantPrincipal principal = new TenantPrincipal(
                        null,
                        "api-key@zer0ut.local",
                        key.getName(),
                        key.getOrganizationId(),
                        "",
                        Role.WAREHOUSE_MANAGER
                );
                setAuth(principal, key.getScopes());
            }
        } else {
            String token = bearer != null ? bearer : extractCookie(request);
            if (token != null) {
                TenantPrincipal parsed = jwtService.verifyToken(token);
                if (parsed != null) {
                    membershipRepository.findWithUserAndOrg(parsed.userId(), parsed.organizationId())
                            .ifPresent(m -> setAuth(toPrincipal(m), null));
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private static TenantPrincipal toPrincipal(OrganizationMembership m) {
        return new TenantPrincipal(
                m.getUser().getId(),
                m.getUser().getEmail(),
                m.getUser().getName(),
                m.getOrganization().getId(),
                m.getOrganization().getName(),
                m.getRole()
        );
    }

    private static void setAuth(TenantPrincipal principal, String rawScopes) {
        List<SimpleGrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + principal.role().name()));
        if (rawScopes != null && !rawScopes.isBlank()) {
            Arrays.stream(rawScopes.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .forEach(s -> authorities.add(new SimpleGrantedAuthority("SCOPE_" + s)));
        }
        var auth = new UsernamePasswordAuthenticationToken(principal, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    private static String extractBearer(HttpServletRequest req) {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            return header.substring(7).trim();
        }
        return null;
    }

    private static String extractCookie(HttpServletRequest req) {
        Cookie[] cookies = req.getCookies();
        if (cookies == null) return null;
        for (Cookie c : cookies) {
            if (SESSION_COOKIE.equals(c.getName())) {
                return c.getValue();
            }
        }
        return null;
    }
}
