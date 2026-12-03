package com.momentum.reflection;

import com.momentum.common.ApiResponse;
import com.momentum.reflection.ReflectionDtos.DailyReviewRequest;
import com.momentum.reflection.ReflectionDtos.FreeEntryRequest;
import com.momentum.reflection.ReflectionDtos.WeeklyReviewRequest;
import com.momentum.security.CurrentUser;
import com.momentum.user.service.SettingsService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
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

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ReflectionController {

    private final ReflectionService service;
    private final SettingsService settings;

    public ReflectionController(ReflectionService service, SettingsService settings) {
        this.service = service;
        this.settings = settings;
    }

    @GetMapping("/journal")
    public ApiResponse<List<Map<String, Object>>> journal(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        String uid = CurrentUser.requireId();
        LocalDate t = to != null ? to : settings.today(uid);
        return ApiResponse.of(service.journal(uid, from != null ? from : t.minusDays(60), t));
    }

    @GetMapping("/journal/daily/{date}")
    public ApiResponse<Map<String, Object>> daily(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(service.daily(CurrentUser.requireId(), date));
    }

    @PutMapping("/journal/daily/{date}")
    public ApiResponse<Map<String, Object>> saveDaily(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                      @Valid @RequestBody DailyReviewRequest r) {
        return ApiResponse.of(service.saveDaily(CurrentUser.requireId(), date, r));
    }

    @PostMapping("/journal")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> addFree(@Valid @RequestBody FreeEntryRequest r) {
        return ApiResponse.of(service.addFree(CurrentUser.requireId(), r));
    }

    @PutMapping("/journal/{id}")
    public ApiResponse<Map<String, Object>> updateFree(@PathVariable String id, @Valid @RequestBody FreeEntryRequest r) {
        return ApiResponse.of(service.updateFree(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/journal/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reviews/weekly")
    public ApiResponse<List<Map<String, Object>>> weeklyList() {
        return ApiResponse.of(service.weeklyList(CurrentUser.requireId()));
    }

    @GetMapping("/reviews/weekly/{date}")
    public ApiResponse<Map<String, Object>> weekly(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(service.weekly(CurrentUser.requireId(), monday(date)));
    }

    @PutMapping("/reviews/weekly/{date}")
    public ApiResponse<Map<String, Object>> saveWeekly(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                       @Valid @RequestBody WeeklyReviewRequest r) {
        return ApiResponse.of(service.saveWeekly(CurrentUser.requireId(), monday(date), r));
    }

    private static LocalDate monday(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
