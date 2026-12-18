package io.zer0ut.backend.dlq;

import io.zer0ut.backend.common.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class DlqService {

    private final DlqEventRepository dlqRepository;

    public DlqService(DlqEventRepository dlqRepository) {
        this.dlqRepository = dlqRepository;
    }

    @Transactional
    public DlqEvent recordFailure(String orgId, String jobType, String payloadJson, String errorMessage) {
        DlqEvent event = new DlqEvent();
        event.setOrganizationId(orgId);
        event.setJobType(jobType);
        event.setPayloadJson(payloadJson != null ? payloadJson : "{}");
        event.setErrorMessage(errorMessage != null ? errorMessage.substring(0, Math.min(errorMessage.length(), 490)) : "Unknown error");
        event.setRetryCount(0);
        event.setMaxRetries(3);
        event.setStatus(DlqEvent.Status.PENDING_RETRY);
        event.setNextRetryAt(Instant.now().plusSeconds(30));
        return dlqRepository.save(event);
    }

    @Transactional(readOnly = true)
    public List<DlqEvent> list(String orgId) {
        return dlqRepository.findTop100ByOrganizationIdOrderByCreatedAtDesc(orgId);
    }

    @Transactional
    public DlqEvent replay(String orgId, String id) {
        DlqEvent event = dlqRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("DLQ event not found"));
        event.setRetryCount(event.getRetryCount() + 1);
        event.setStatus(DlqEvent.Status.REPLAYED);
        event.setResolvedAt(Instant.now());
        return dlqRepository.save(event);
    }

    @Transactional
    public DlqEvent discard(String orgId, String id) {
        DlqEvent event = dlqRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("DLQ event not found"));
        event.setStatus(DlqEvent.Status.DISCARDED);
        event.setResolvedAt(Instant.now());
        return dlqRepository.save(event);
    }
}
