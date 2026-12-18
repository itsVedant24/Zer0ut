package io.zer0ut.backend.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.organization.Role;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey key;
    private final long expirationMs;

    public JwtService(
            @Value("${zer0ut.security.jwt-secret}") String secret,
            @Value("${zer0ut.security.jwt-expiration-ms}") long expirationMs
    ) {
        if (secret == null || secret.length() < 32) {
            throw new IllegalArgumentException("JWT secret must be at least 32 characters");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
    }

    public String signToken(TenantPrincipal principal) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .subject(principal.userId())
                .claim("email", principal.email())
                .claim("name", principal.name())
                .claim("organizationId", principal.organizationId())
                .claim("organizationName", principal.organizationName())
                .claim("role", principal.role().name())
                .issuedAt(new Date(now))
                .expiration(new Date(now + expirationMs))
                .signWith(key)
                .compact();
    }

    public TenantPrincipal verifyToken(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String userId = claims.getSubject();
            String orgId = claims.get("organizationId", String.class);
            String roleStr = claims.get("role", String.class);
            if (userId == null || orgId == null || roleStr == null) return null;

            return new TenantPrincipal(
                    userId,
                    claims.get("email", String.class),
                    claims.get("name", String.class),
                    orgId,
                    claims.get("organizationName", String.class),
                    Role.valueOf(roleStr)
            );
        } catch (Exception e) {
            return null;
        }
    }
}
