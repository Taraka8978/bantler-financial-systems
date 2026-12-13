package com.bantler.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI bantlerOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title("Bantler Financial Systems API")
                        .version("v1")
                        .description("Bantler Markets & Bantler Core paper-trading simulation, matching engine, portfolio accounting, and analytics REST API."));
    }
}
