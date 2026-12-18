package io.zer0ut.backend.common;

import io.zer0ut.backend.organization.Role;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

public record TenantPrincipal(
        String userId,
        String email,
        String name,
        String organizationId,
        String organizationName,
        Role role
) {
    public static TenantPrincipal current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof TenantPrincipal principal)) {
            throw ApiException.unauthorized("Authentication required");
        }
        return principal;
    }
}
