package io.zer0ut.backend;

import io.zer0ut.backend.apikey.RateLimitService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitServiceTest {

    @Test
    void slidingWindow_allowsUpToLimitAndBlocksExcess() {
        RateLimitService service = new RateLimitService();
        for (int i = 0; i < 3; i++) {
            var decision = service.checkAndConsume("key_test", 3);
            assertThat(decision.allowed()).isTrue();
        }
        var blocked = service.checkAndConsume("key_test", 3);
        assertThat(blocked.allowed()).isFalse();
        assertThat(blocked.remaining()).isZero();
    }
}
