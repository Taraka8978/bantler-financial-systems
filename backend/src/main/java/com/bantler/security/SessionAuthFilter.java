package com.bantler.security;

import com.bantler.config.BantlerProperties;
import com.bantler.domain.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;

@Component
public class SessionAuthFilter extends OncePerRequestFilter {

    private final SessionTokenService tokenService;
    private final UserRepository userRepository;
    private final BantlerProperties properties;

    public SessionAuthFilter(
            SessionTokenService tokenService,
            UserRepository userRepository,
            BantlerProperties properties
    ) {
        this.tokenService = tokenService;
        this.userRepository = userRepository;
        this.properties = properties;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = extractCookie(request, properties.getSecurity().getCookieName());
            if (token != null) {
                tokenService.verifyToken(token, Instant.now())
                        .flatMap(user -> userRepository.findById(user.userId())
                                .filter(entity -> entity.isActive())
                                .map(entity -> new AuthenticatedUser(entity.getId(), entity.getEmail(), entity.getRole())))
                        .ifPresent(activeUser -> {
                            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                                    activeUser,
                                    null,
                                    List.of(new SimpleGrantedAuthority("ROLE_" + activeUser.role().toUpperCase()))
                            );
                            SecurityContextHolder.getContext().setAuthentication(auth);
                        });
            }
        }
        filterChain.doFilter(request, response);
    }

    private static String extractCookie(HttpServletRequest request, String cookieName) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (cookieName.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
