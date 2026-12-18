package io.zer0ut.backend.apikey;

import io.zer0ut.backend.common.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

@Service
public class ApiKeyService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final ApiKeyRepository apiKeyRepository;

    public ApiKeyService(ApiKeyRepository apiKeyRepository) {
        this.apiKeyRepository = apiKeyRepository;
    }

    public record GeneratedKey(ApiKey entity, String rawKey) {}

    public static String sha256Hex(String rawKey) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawKey.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    @Transactional
    public GeneratedKey createKey(String orgId, String name, String scopes, Integer rateLimitPerMin) {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        String rawKey = "z0_live_" + HexFormat.of().formatHex(bytes);
        String prefix = rawKey.substring(0, 14);
        String hash = sha256Hex(rawKey);

        ApiKey key = new ApiKey();
        key.setOrganizationId(orgId);
        key.setName(name.trim());
        key.setKeyHash(hash);
        key.setPrefix(prefix);
        if (scopes != null && !scopes.isBlank()) key.setScopes(scopes.trim());
        if (rateLimitPerMin != null && rateLimitPerMin > 0) key.setRateLimitPerMin(rateLimitPerMin);
        return new GeneratedKey(apiKeyRepository.save(key), rawKey);
    }

    @Transactional(readOnly = true)
    public List<ApiKey> listKeys(String orgId) {
        return apiKeyRepository.findAllByOrganizationIdOrderByCreatedAtDesc(orgId);
    }

    @Transactional
    public void revokeKey(String orgId, String id) {
        ApiKey key = apiKeyRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("API key not found"));
        key.setRevokedAt(Instant.now());
        apiKeyRepository.save(key);
    }

    @Transactional
    public Optional<ApiKey> authenticateRawKey(String rawKey) {
        String hash = sha256Hex(rawKey);
        Optional<ApiKey> found = apiKeyRepository.findByKeyHash(hash)
                .filter(k -> k.getRevokedAt() == null);
        found.ifPresent(k -> {
            k.setLastUsedAt(Instant.now());
            apiKeyRepository.save(k);
        });
        return found;
    }
}
