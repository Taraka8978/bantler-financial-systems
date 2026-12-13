package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.config.BantlerProperties;
import com.bantler.domain.entity.*;
import com.bantler.domain.repository.*;
import com.bantler.security.AuthenticatedUser;
import com.bantler.security.SessionTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final AccountLedgerEntryRepository ledgerRepository;
    private final WatchlistRepository watchlistRepository;
    private final WatchlistItemRepository watchlistItemRepository;
    private final PasswordEncoder passwordEncoder;
    private final SessionTokenService tokenService;
    private final AuditService auditService;
    private final BantlerProperties properties;

    public AuthService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            AccountLedgerEntryRepository ledgerRepository,
            WatchlistRepository watchlistRepository,
            WatchlistItemRepository watchlistItemRepository,
            PasswordEncoder passwordEncoder,
            SessionTokenService tokenService,
            AuditService auditService,
            BantlerProperties properties
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.ledgerRepository = ledgerRepository;
        this.watchlistRepository = watchlistRepository;
        this.watchlistItemRepository = watchlistItemRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.auditService = auditService;
        this.properties = properties;
    }

    public record AuthResult(UserEntity user, AccountEntity account, String sessionToken) {}

    @Transactional
    public AuthResult register(String rawEmail, String rawPassword, String rawFullName, String clientIp) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BantlerException(HttpStatus.CONFLICT, "EMAIL_ALREADY_REGISTERED",
                    "An account with this email address already exists.");
        }

        Instant now = Instant.now();
        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setFullName(rawFullName.trim());
        user.setRole("USER");
        user.setActive(true);
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        userRepository.save(user);

        BigDecimal initialCash = properties.getSimulator().getInitialPaperCash();
        AccountEntity account = new AccountEntity();
        account.setId(UUID.randomUUID());
        account.setUserId(userId);
        account.setAccountCode("BTL-" + userId.toString().substring(0, 8).toUpperCase(Locale.ROOT));
        account.setCurrency("USD");
        account.setCashBalance(initialCash);
        account.setReservedCash(BigDecimal.ZERO);
        account.setInitialCash(initialCash);
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        accountRepository.save(account);

        AccountLedgerEntryEntity funding = new AccountLedgerEntryEntity();
        funding.setId(UUID.randomUUID());
        funding.setAccountId(account.getId());
        funding.setEntryType("INITIAL_FUNDING");
        funding.setCashDelta(initialCash);
        funding.setReservedDelta(BigDecimal.ZERO);
        funding.setBalanceAfter(initialCash);
        funding.setReservedAfter(BigDecimal.ZERO);
        funding.setReferenceId(account.getAccountCode());
        funding.setDescription("Initial simulated paper-trading cash allocation");
        funding.setCreatedAt(now);
        ledgerRepository.save(funding);

        WatchlistEntity watchlist = new WatchlistEntity();
        watchlist.setId(UUID.randomUUID());
        watchlist.setUserId(userId);
        watchlist.setName("Core Watchlist");
        watchlist.setDefault(true);
        watchlist.setCreatedAt(now);
        watchlistRepository.save(watchlist);

        for (String sym : List.of("BTLX", "NVRX", "STRD", "QNTX")) {
            WatchlistItemEntity item = new WatchlistItemEntity();
            item.setId(UUID.randomUUID());
            item.setWatchlistId(watchlist.getId());
            item.setSymbol(sym);
            item.setAddedAt(now);
            watchlistItemRepository.save(item);
        }

        auditService.record(userId, "USER_REGISTERED", "USER", userId.toString(), clientIp,
                "Registered simulated paper-trading account " + account.getAccountCode());

        String token = tokenService.createToken(new AuthenticatedUser(userId, email, user.getRole()), now);
        return new AuthResult(user, account, token);
    }

    @Transactional
    public AuthResult login(String rawEmail, String rawPassword, String clientIp) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        UserEntity user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new BantlerException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                        "Invalid email or password."));

        if (!user.isActive() || !passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            auditService.record(user.getId(), "LOGIN_FAILED", "USER", user.getId().toString(), clientIp,
                    "Failed login attempt");
            throw new BantlerException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                    "Invalid email or password.");
        }

        AccountEntity account = accountRepository.findByUserId(user.getId())
                .orElseThrow(() -> new BantlerException(HttpStatus.INTERNAL_SERVER_ERROR, "ACCOUNT_MISSING",
                        "Associated trading account was not found."));

        Instant now = Instant.now();
        auditService.record(user.getId(), "USER_LOGIN", "USER", user.getId().toString(), clientIp,
                "Authenticated session established");
        String token = tokenService.createToken(new AuthenticatedUser(user.getId(), user.getEmail(), user.getRole()), now);
        return new AuthResult(user, account, token);
    }

    @Transactional(readOnly = true)
    public UserEntity getUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found."));
    }

    @Transactional(readOnly = true)
    public AccountEntity getAccountByUserId(UUID userId) {
        return accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "Trading account not found."));
    }

    @Transactional
    public UserEntity updateProfile(UUID userId, String fullName, String clientIp) {
        UserEntity user = getUser(userId);
        user.setFullName(fullName.trim());
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        auditService.record(userId, "PROFILE_UPDATED", "USER", userId.toString(), clientIp,
                "Updated display name");
        return user;
    }
}
