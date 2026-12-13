package com.bantler.service;

import com.bantler.domain.entity.UserEntity;
import com.bantler.domain.repository.UserRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds clearly synthetic local-development accounts ONLY in non-production profiles.
 */
@Component
@Profile({"local-h2", "dev"})
@Order(2)
public class DevSeedRunner implements ApplicationRunner {

    private final AuthService authService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DevSeedRunner(
            AuthService authService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.authService = authService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userRepository.findByEmailIgnoreCase("trader@bantler.local").isEmpty()) {
            authService.register("trader@bantler.local", "BantlerDemo!2026", "Alex Mercer (Demo Trader)", "127.0.0.1");
        }
        if (userRepository.findByEmailIgnoreCase("admin@bantler.local").isEmpty()) {
            AuthService.AuthResult adminRes = authService.register(
                    "admin@bantler.local", "BantlerAdmin!2026", "Bantler Sim Operator", "127.0.0.1");
            UserEntity admin = adminRes.user();
            admin.setRole("ADMIN");
            admin.setPasswordHash(passwordEncoder.encode("BantlerAdmin!2026"));
            userRepository.save(admin);
        }
    }
}
