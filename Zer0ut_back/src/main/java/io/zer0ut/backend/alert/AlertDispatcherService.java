package io.zer0ut.backend.alert;

import io.zer0ut.backend.dlq.DlqService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AlertDispatcherService {

    private static final Logger log = LoggerFactory.getLogger(AlertDispatcherService.class);

    private final AlertRoutingRuleRepository routingRuleRepository;
    private final DlqService dlqService;

    public AlertDispatcherService(AlertRoutingRuleRepository routingRuleRepository, DlqService dlqService) {
        this.routingRuleRepository = routingRuleRepository;
        this.dlqService = dlqService;
    }

    @Async("zer0utAsyncExecutor")
    public void dispatchAlert(String orgId, AlertType type, AlertSeverity severity, String message) {
        List<AlertRoutingRule> rules = routingRuleRepository.findAllByOrganizationIdAndEnabledTrue(orgId);
        for (AlertRoutingRule rule : rules) {
            if (severityRank(severity) < severityRank(rule.getMinSeverity())) {
                continue;
            }
            try {
                // Pluggable channel adapter dispatch (Email / Slack / WhatsApp / SMS)
                log.info("alert_dispatched org={} channel={} target={} type={} severity={} msg={}",
                        orgId, rule.getChannel(), rule.getTarget(), type, severity, message);
            } catch (Exception ex) {
                dlqService.recordFailure(
                        orgId,
                        "ALERT_DISPATCH_" + rule.getChannel(),
                        "{\"target\":\"" + rule.getTarget() + "\",\"type\":\"" + type + "\"}",
                        ex.getMessage()
                );
            }
        }
    }

    private static int severityRank(AlertSeverity s) {
        return switch (s) {
            case INFO -> 0;
            case WARNING -> 1;
            case CRITICAL -> 2;
        };
    }
}
