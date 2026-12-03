package com.momentum.distraction;

import com.momentum.common.ApiResponse;
import com.momentum.distraction.DistractionDtos.ItemRequest;
import com.momentum.distraction.DistractionDtos.OverrideRequest;
import com.momentum.distraction.DistractionDtos.ScheduleRequest;
import com.momentum.distraction.DistractionDtos.TokenRequest;
import com.momentum.distraction.DistractionDtos.UsageReport;
import com.momentum.focus.FocusDtos.DistractionRequest;
import com.momentum.focus.FocusService;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class DistractionController {

    private final DistractionService service;
    private final FocusService focus;

    public DistractionController(DistractionService service, FocusService focus) {
        this.service = service;
        this.focus = focus;
    }

    @GetMapping("/distractions/categories")
    public ApiResponse<List<Map<String, Object>>> categories() {
        return ApiResponse.of(service.categories());
    }

    /** A distraction noticed outside a focus session (or captured from the extension's blocked page). */
    @PostMapping("/distractions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> record(@Valid @RequestBody DistractionRequest r) {
        return ApiResponse.of(focus.recordDistraction(CurrentUser.requireId(), null, r, "MANUAL"));
    }

    @DeleteMapping("/distractions/{id}")
    public ResponseEntity<Void> deleteEvent(@PathVariable String id) {
        service.deleteEvent(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/distractions/stats")
    public ApiResponse<Map<String, Object>> stats(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.of(service.stats(CurrentUser.requireId(), Math.max(1, Math.min(days, 365))));
    }

    @GetMapping("/distractions/items")
    public ApiResponse<List<Map<String, Object>>> items() {
        return ApiResponse.of(service.items(CurrentUser.requireId()));
    }

    @PostMapping("/distractions/items")
    public ApiResponse<List<Map<String, Object>>> addItem(@Valid @RequestBody ItemRequest r) {
        return ApiResponse.of(service.saveItem(CurrentUser.requireId(), null, r));
    }

    @PutMapping("/distractions/items/{id}")
    public ApiResponse<List<Map<String, Object>>> updateItem(@PathVariable String id, @Valid @RequestBody ItemRequest r) {
        return ApiResponse.of(service.saveItem(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/distractions/items/{id}")
    public ApiResponse<List<Map<String, Object>>> deleteItem(@PathVariable String id) {
        return ApiResponse.of(service.deleteItem(CurrentUser.requireId(), id));
    }

    @GetMapping("/distractions/schedules")
    public ApiResponse<List<Map<String, Object>>> schedules() {
        return ApiResponse.of(service.schedules(CurrentUser.requireId()));
    }

    @PostMapping("/distractions/schedules")
    public ApiResponse<List<Map<String, Object>>> addSchedule(@Valid @RequestBody ScheduleRequest r) {
        return ApiResponse.of(service.saveSchedule(CurrentUser.requireId(), null, r));
    }

    @PutMapping("/distractions/schedules/{id}")
    public ApiResponse<List<Map<String, Object>>> updateSchedule(@PathVariable String id, @Valid @RequestBody ScheduleRequest r) {
        return ApiResponse.of(service.saveSchedule(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/distractions/schedules/{id}")
    public ApiResponse<List<Map<String, Object>>> deleteSchedule(@PathVariable String id) {
        return ApiResponse.of(service.deleteSchedule(CurrentUser.requireId(), id));
    }

    @GetMapping("/distractions/overrides")
    public ApiResponse<List<Map<String, Object>>> overrides(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.of(service.overrides(CurrentUser.requireId(), Math.max(1, Math.min(days, 365))));
    }

    @PostMapping("/distractions/overrides")
    public ApiResponse<Map<String, Object>> override(@Valid @RequestBody OverrideRequest r) {
        return ApiResponse.of(service.override(CurrentUser.requireId(), r));
    }

    @GetMapping("/extension/tokens")
    public ApiResponse<List<Map<String, Object>>> tokens() {
        return ApiResponse.of(service.tokens(CurrentUser.requireId()));
    }

    @PostMapping("/extension/tokens")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> createToken(@Valid @RequestBody TokenRequest r) {
        return ApiResponse.of(service.createToken(CurrentUser.requireId(), r.label()));
    }

    @DeleteMapping("/extension/tokens/{id}")
    public ResponseEntity<Void> revokeToken(@PathVariable String id) {
        service.revokeToken(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    // Endpoints below are also reachable with an extension token (X-Momentum-Token header).

    @GetMapping("/extension/config")
    public ApiResponse<Map<String, Object>> extensionConfig() {
        return ApiResponse.of(service.extensionConfig(CurrentUser.requireId()));
    }

    @PostMapping("/extension/usage")
    public ResponseEntity<Void> usage(@Valid @RequestBody UsageReport r) {
        service.reportUsage(CurrentUser.requireId(), r);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/extension/distractions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> extensionDistraction(@Valid @RequestBody DistractionRequest r) {
        return ApiResponse.of(focus.recordDistraction(CurrentUser.requireId(), null, r, "EXTENSION"));
    }

    @PostMapping("/extension/overrides")
    public ApiResponse<Map<String, Object>> extensionOverride(@Valid @RequestBody OverrideRequest r) {
        return ApiResponse.of(service.override(CurrentUser.requireId(), r));
    }
}
