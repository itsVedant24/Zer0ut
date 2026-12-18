package io.zer0ut.backend.enterprise;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sso_configs")
public class SsoConfig {

    public enum Provider { SAML, OIDC }

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, unique = true, length = 64)
    private String organizationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Provider provider = Provider.OIDC;

    @Column(nullable = false, length = 120)
    private String domain = "";

    @Column(name = "issuer_url", nullable = false, length = 500)
    private String issuerUrl = "";

    @Column(name = "client_id", nullable = false, length = 200)
    private String clientId = "";

    @Column(name = "metadata_url", nullable = false, length = 500)
    private String metadataUrl = "";

    @Column(nullable = false)
    private boolean enabled = false;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "sso_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        this.updatedAt = Instant.now();
    }

    @PreUpdate
    void preUpdate() {
        this.updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public Provider getProvider() { return provider; }
    public void setProvider(Provider provider) { this.provider = provider; }
    public String getDomain() { return domain; }
    public void setDomain(String domain) { this.domain = domain; }
    public String getIssuerUrl() { return issuerUrl; }
    public void setIssuerUrl(String issuerUrl) { this.issuerUrl = issuerUrl; }
    public String getClientId() { return clientId; }
    public void setClientId(String clientId) { this.clientId = clientId; }
    public String getMetadataUrl() { return metadataUrl; }
    public void setMetadataUrl(String metadataUrl) { this.metadataUrl = metadataUrl; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public Instant getUpdatedAt() { return updatedAt; }
}
