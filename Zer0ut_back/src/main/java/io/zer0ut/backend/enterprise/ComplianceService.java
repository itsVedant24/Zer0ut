package io.zer0ut.backend.enterprise;

import io.zer0ut.backend.apikey.ApiKeyService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class ComplianceService {

    private final ComplianceAuditLogRepository auditRepo;
    private final SsoConfigRepository ssoRepo;

    public ComplianceService(ComplianceAuditLogRepository auditRepo, SsoConfigRepository ssoRepo) {
        this.auditRepo = auditRepo;
        this.ssoRepo = ssoRepo;
    }

    @Transactional
    public ComplianceAuditLog recordAudit(
            String orgId,
            String actorId,
            String actorEmail,
            String action,
            String resourceType,
            String resourceId,
            String detailsJson
    ) {
        String raw = orgId + "|" + actorEmail + "|" + action + "|" + resourceType + "|" + resourceId + "|" + Instant.now();
        ComplianceAuditLog logEntry = new ComplianceAuditLog();
        logEntry.setOrganizationId(orgId);
        logEntry.setActorId(actorId);
        logEntry.setActorEmail(actorEmail != null ? actorEmail : "system");
        logEntry.setAction(action);
        logEntry.setResourceType(resourceType);
        logEntry.setResourceId(resourceId != null ? resourceId : "");
        logEntry.setDetailsJson(detailsJson != null ? detailsJson : "{}");
        logEntry.setChecksumSha256(ApiKeyService.sha256Hex(raw));
        return auditRepo.save(logEntry);
    }

    @Transactional(readOnly = true)
    public List<ComplianceAuditLog> listAuditLogs(String orgId) {
        return auditRepo.findTop200ByOrganizationIdOrderByCreatedAtDesc(orgId);
    }

    @Transactional(readOnly = true)
    public SsoConfig getOrDefaultSso(String orgId) {
        return ssoRepo.findByOrganizationId(orgId).orElseGet(() -> {
            SsoConfig cfg = new SsoConfig();
            cfg.setOrganizationId(orgId);
            return cfg;
        });
    }

    @Transactional
    public SsoConfig saveSso(
            String orgId,
            SsoConfig.Provider provider,
            String domain,
            String issuerUrl,
            String clientId,
            String metadataUrl,
            boolean enabled,
            String actorId,
            String actorEmail
    ) {
        SsoConfig cfg = ssoRepo.findByOrganizationId(orgId).orElseGet(() -> {
            SsoConfig c = new SsoConfig();
            c.setOrganizationId(orgId);
            return c;
        });
        cfg.setProvider(provider);
        cfg.setDomain(domain != null ? domain.trim() : "");
        cfg.setIssuerUrl(issuerUrl != null ? issuerUrl.trim() : "");
        cfg.setClientId(clientId != null ? clientId.trim() : "");
        cfg.setMetadataUrl(metadataUrl != null ? metadataUrl.trim() : "");
        cfg.setEnabled(enabled);
        cfg = ssoRepo.save(cfg);

        recordAudit(orgId, actorId, actorEmail, "SSO_CONFIG_UPDATED", "SSO_CONFIG", cfg.getId(),
                "{\"provider\":\"" + provider + "\",\"enabled\":" + enabled + "}");
        return cfg;
    }
}
