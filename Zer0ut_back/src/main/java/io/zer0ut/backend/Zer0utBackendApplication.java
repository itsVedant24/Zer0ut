package io.zer0ut.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@EnableAsync
public class Zer0utBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(Zer0utBackendApplication.class, args);
    }
}
