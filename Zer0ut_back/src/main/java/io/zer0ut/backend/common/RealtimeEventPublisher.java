package io.zer0ut.backend.common;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;

@Service
public class RealtimeEventPublisher {

    private final SimpMessagingTemplate messagingTemplate;

    public RealtimeEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public record RealtimeEvent(String type, String title, String detail, Instant timestamp) {}

    @Async("zer0utAsyncExecutor")
    public void publish(String organizationId, String type, String title, String detail) {
        RealtimeEvent event = new RealtimeEvent(type, title, detail, Instant.now());
        messagingTemplate.convertAndSend("/topic/org." + organizationId, Map.of(
                "type", event.type(),
                "title", event.title(),
                "detail", event.detail(),
                "timestamp", event.timestamp().toString()
        ));
    }
}
