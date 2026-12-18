package io.zer0ut.backend.alert;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/alert-routing")
public class AlertRoutingController {

    private final AlertRoutingRuleRepository ruleRepository;

    public AlertRoutingController(AlertRoutingRuleRepository ruleRepository) {
        this.ruleRepository = ruleRepository;
    }

    public record CreateRuleRequest(
            @NotNull AlertRoutingRule.Channel channel,
            @NotBlank String target,
            @NotNull AlertSeverity minSeverity
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<AlertRoutingRule>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(ruleRepository.findAllByOrganizationIdOrderByCreatedAtDesc(orgId)));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<AlertRoutingRule>> create(@Valid @RequestBody CreateRuleRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        AlertRoutingRule rule = new AlertRoutingRule();
        rule.setOrganizationId(orgId);
        rule.setChannel(req.channel());
        rule.setTarget(req.target().trim());
        rule.setMinSeverity(req.minSeverity());
        rule.setEnabled(true);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(ruleRepository.save(rule)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        AlertRoutingRule rule = ruleRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Routing rule not found"));
        ruleRepository.delete(rule);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }
}
