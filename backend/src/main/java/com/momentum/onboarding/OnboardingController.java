package com.momentum.onboarding;

import com.momentum.common.ApiResponse;
import com.momentum.onboarding.OnboardingDtos.OnboardingRequest;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/onboarding")
public class OnboardingController {

    private final OnboardingService onboarding;

    public OnboardingController(OnboardingService onboarding) {
        this.onboarding = onboarding;
    }

    @GetMapping
    public ApiResponse<Map<String, Object>> get() {
        return ApiResponse.of(onboarding.get(CurrentUser.requireId()));
    }

    @PostMapping
    public ApiResponse<Map<String, Object>> complete(@Valid @RequestBody OnboardingRequest r) {
        return ApiResponse.of(onboarding.complete(CurrentUser.requireId(), r));
    }
}
