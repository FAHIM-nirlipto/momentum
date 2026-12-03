package com.momentum.focus;

import com.momentum.common.ApiResponse;
import com.momentum.focus.FocusDtos.AbandonRequest;
import com.momentum.focus.FocusDtos.CompleteRequest;
import com.momentum.focus.FocusDtos.DistractionRequest;
import com.momentum.focus.FocusDtos.ExtendRequest;
import com.momentum.focus.FocusDtos.StartRequest;
import com.momentum.security.CurrentUser;
import com.momentum.user.service.SettingsService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/focus")
public class FocusController {

    private final FocusService focus;
    private final SettingsService settings;

    public FocusController(FocusService focus, SettingsService settings) {
        this.focus = focus;
        this.settings = settings;
    }

    @PostMapping("/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> start(@Valid @RequestBody StartRequest r) {
        return ApiResponse.of(focus.start(CurrentUser.requireId(), r));
    }

    @GetMapping("/current")
    public ApiResponse<Map<String, Object>> current() {
        return ApiResponse.of(focus.current(CurrentUser.requireId()));
    }

    @GetMapping("/sessions")
    public ApiResponse<List<Map<String, Object>>> history(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        String uid = CurrentUser.requireId();
        LocalDate t = to != null ? to : settings.today(uid);
        return ApiResponse.of(focus.history(uid, from != null ? from : t.minusDays(29), t));
    }

    @GetMapping("/resume-hint")
    public ApiResponse<Map<String, Object>> resumeHint(@RequestParam(required = false) String taskId) {
        return ApiResponse.of(focus.resumeHint(CurrentUser.requireId(), taskId));
    }

    @GetMapping("/sessions/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(focus.get(CurrentUser.requireId(), id));
    }

    @PostMapping("/sessions/{id}/pause")
    public ApiResponse<Map<String, Object>> pause(@PathVariable String id) {
        return ApiResponse.of(focus.pause(CurrentUser.requireId(), id));
    }

    @PostMapping("/sessions/{id}/resume")
    public ApiResponse<Map<String, Object>> resume(@PathVariable String id) {
        return ApiResponse.of(focus.resume(CurrentUser.requireId(), id));
    }

    @PostMapping("/sessions/{id}/extend")
    public ApiResponse<Map<String, Object>> extend(@PathVariable String id, @Valid @RequestBody ExtendRequest r) {
        return ApiResponse.of(focus.extend(CurrentUser.requireId(), id, r.minutes()));
    }

    @PostMapping("/sessions/{id}/complete")
    public ApiResponse<Map<String, Object>> complete(@PathVariable String id, @Valid @RequestBody CompleteRequest r) {
        return ApiResponse.of(focus.complete(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/sessions/{id}/abandon")
    public ApiResponse<Map<String, Object>> abandon(@PathVariable String id, @Valid @RequestBody(required = false) AbandonRequest r) {
        return ApiResponse.of(focus.abandon(CurrentUser.requireId(), id, r == null ? null : r.reviewNote(), r == null ? null : r.parkNote()));
    }

    @PostMapping("/sessions/{id}/distractions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> distraction(@PathVariable String id, @Valid @RequestBody DistractionRequest r) {
        return ApiResponse.of(focus.recordDistraction(CurrentUser.requireId(), id, r, "MANUAL"));
    }

    @GetMapping("/stats")
    public ApiResponse<Map<String, Object>> stats(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.of(focus.stats(CurrentUser.requireId(), Math.max(1, Math.min(days, 365))));
    }
}
