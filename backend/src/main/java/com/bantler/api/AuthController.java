package com.bantler.api;

import com.bantler.config.BantlerProperties;
import com.bantler.domain.entity.AccountEntity;
import com.bantler.domain.entity.UserEntity;
import com.bantler.security.AuthenticatedUser;
import com.bantler.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final BantlerProperties properties;

    public AuthController(AuthService authService, BantlerProperties properties) {
        this.authService = authService;
        this.properties = properties;
    }

    public record RegisterRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(min = 2, max = 120) String fullName
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName
    ) {}

    public record UserAccountResponse(
            UUID userId,
            String email,
            String fullName,
            String role,
            UUID accountId,
            String accountCode,
            String currency,
            BigDecimal cashBalance,
            BigDecimal reservedCash,
            BigDecimal availableCash
    ) {}

    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf() {
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    @GetMapping("/session")
    public ResponseEntity<Map<String, Object>> session(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal == null) {
            return ResponseEntity.ok(Map.of("authenticated", false));
        }
        UserEntity user = authService.getUser(principal.userId());
        AccountEntity account = authService.getAccountByUserId(principal.userId());
        return ResponseEntity.ok(Map.of(
                "authenticated", true,
                "user", toResponse(user, account)
        ));
    }

    @PostMapping("/register")
    public ResponseEntity<UserAccountResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        AuthService.AuthResult result = authService.register(
                request.email(), request.password(), request.fullName(), httpRequest.getRemoteAddr()
        );
        attachSessionCookie(httpResponse, result.sessionToken(), properties.getSecurity().getSessionTtlSeconds());
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(result.user(), result.account()));
    }

    @PostMapping("/login")
    public ResponseEntity<UserAccountResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        AuthService.AuthResult result = authService.login(
                request.email(), request.password(), httpRequest.getRemoteAddr()
        );
        attachSessionCookie(httpResponse, result.sessionToken(), properties.getSecurity().getSessionTtlSeconds());
        return ResponseEntity.ok(toResponse(result.user(), result.account()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletResponse httpResponse) {
        attachSessionCookie(httpResponse, "", 0);
        return ResponseEntity.ok(Map.of("status", "logged_out"));
    }

    @GetMapping("/me")
    public ResponseEntity<UserAccountResponse> me(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        UserEntity user = authService.getUser(principal.userId());
        AccountEntity account = authService.getAccountByUserId(principal.userId());
        return ResponseEntity.ok(toResponse(user, account));
    }

    @PatchMapping("/profile")
    public ResponseEntity<UserAccountResponse> updateProfile(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody UpdateProfileRequest request,
            HttpServletRequest httpRequest
    ) {
        UserEntity updated = authService.updateProfile(principal.userId(), request.fullName(), httpRequest.getRemoteAddr());
        AccountEntity account = authService.getAccountByUserId(principal.userId());
        return ResponseEntity.ok(toResponse(updated, account));
    }

    private void attachSessionCookie(HttpServletResponse response, String token, long maxAgeSeconds) {
        ResponseCookie cookie = ResponseCookie.from(properties.getSecurity().getCookieName(), token)
                .httpOnly(true)
                .secure(properties.getSecurity().isCookieSecure())
                .sameSite(properties.getSecurity().getCookieSameSite())
                .path("/")
                .maxAge(Duration.ofSeconds(maxAgeSeconds))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private static UserAccountResponse toResponse(UserEntity user, AccountEntity account) {
        return new UserAccountResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getRole(),
                account.getId(),
                account.getAccountCode(),
                account.getCurrency(),
                account.getCashBalance(),
                account.getReservedCash(),
                account.getAvailableCash()
        );
    }
}
