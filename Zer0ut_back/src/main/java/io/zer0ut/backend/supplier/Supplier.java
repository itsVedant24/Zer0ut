package io.zer0ut.backend.supplier;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "suppliers")
public class Supplier {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "contact_name", nullable = false, length = 120)
    private String contactName = "";

    @Column(nullable = false, length = 255)
    private String email = "";

    @Column(nullable = false, length = 40)
    private String phone = "";

    @Column(name = "lead_time_days", nullable = false)
    private int leadTimeDays = 7;

    @Column(name = "moq_default", nullable = false)
    private int moqDefault = 10;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "sup_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.createdAt == null) this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContactName() { return contactName; }
    public void setContactName(String contactName) { this.contactName = contactName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public int getLeadTimeDays() { return leadTimeDays; }
    public void setLeadTimeDays(int leadTimeDays) { this.leadTimeDays = leadTimeDays; }
    public int getMoqDefault() { return moqDefault; }
    public void setMoqDefault(int moqDefault) { this.moqDefault = moqDefault; }
    public Instant getCreatedAt() { return createdAt; }
}
