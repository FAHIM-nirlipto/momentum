package com.momentum.time;

import com.momentum.common.ApiResponse;
import com.momentum.security.CurrentUser;
import com.momentum.time.TimeDtos.AuditRequest;
import com.momentum.time.TimeDtos.CategoryRequest;
import com.momentum.time.TimeDtos.EntryRequest;
import com.momentum.time.TimeDtos.RatingRequest;
import com.momentum.time.TimeDtos.TimerStartRequest;
import com.momentum.time.TimeDtos.TimerStopRequest;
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
@RequestMapping("/api/v1/time")
public class TimeController {

    private final TimeService time;
    private final SettingsService settings;

    public TimeController(TimeService time, SettingsService settings) {
        this.time = time;
        this.settings = settings;
    }

    @GetMapping("/categories")
    public ApiResponse<List<Map<String, Object>>> categories() {
        return ApiResponse.of(time.categories(CurrentUser.requireId()));
    }

    @PostMapping("/categories")
    public ApiResponse<List<Map<String, Object>>> addCategory(@Valid @RequestBody CategoryRequest r) {
        return ApiResponse.of(time.addCategory(CurrentUser.requireId(), r));
    }

    @DeleteMapping("/categories/{id}")
    public ApiResponse<List<Map<String, Object>>> archiveCategory(@PathVariable String id) {
        return ApiResponse.of(time.archiveCategory(CurrentUser.requireId(), id));
    }

    @GetMapping("/entries")
    public ApiResponse<List<Map<String, Object>>> entries(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        String uid = CurrentUser.requireId();
        return ApiResponse.of(time.entries(uid, date != null ? date : settings.today(uid)));
    }

    @PostMapping("/entries")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> add(@Valid @RequestBody EntryRequest r) {
        return ApiResponse.of(time.addEntry(CurrentUser.requireId(), r));
    }

    @PutMapping("/entries/{id}")
    public ApiResponse<Map<String, Object>> update(@PathVariable String id, @Valid @RequestBody EntryRequest r) {
        return ApiResponse.of(time.updateEntry(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/entries/{id}/rating")
    public ApiResponse<Map<String, Object>> rate(@PathVariable String id, @Valid @RequestBody RatingRequest r) {
        return ApiResponse.of(time.rate(CurrentUser.requireId(), id, r.valueRating()));
    }

    @DeleteMapping("/entries/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        time.deleteEntry(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/timer")
    public ApiResponse<Map<String, Object>> timer() {
        return ApiResponse.of(time.running(CurrentUser.requireId()));
    }

    @PostMapping("/timer/start")
    public ApiResponse<Map<String, Object>> start(@Valid @RequestBody TimerStartRequest r) {
        return ApiResponse.of(time.startTimer(CurrentUser.requireId(), r));
    }

    @PostMapping("/timer/stop")
    public ApiResponse<Map<String, Object>> stop(@RequestBody(required = false) TimerStopRequest r) {
        return ApiResponse.of(time.stopTimer(CurrentUser.requireId(), r == null ? null : r.endAt()));
    }

    @GetMapping("/report/day/{date}")
    public ApiResponse<Map<String, Object>> day(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(time.dayReport(CurrentUser.requireId(), date));
    }

    @GetMapping("/report/week/{date}")
    public ApiResponse<Map<String, Object>> week(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(time.weekReport(CurrentUser.requireId(), date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))));
    }

    @PutMapping("/audits/{period}/{date}")
    public ApiResponse<Map<String, Object>> audit(@PathVariable String period,
                                                  @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                  @Valid @RequestBody AuditRequest r) {
        String p = period.toUpperCase();
        if (!p.equals("DAY") && !p.equals("WEEK")) {
            throw com.momentum.common.error.ApiException.badRequest("period must be DAY or WEEK");
        }
        LocalDate start = p.equals("WEEK") ? date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : date;
        return ApiResponse.of(time.saveAudit(CurrentUser.requireId(), p, start, r));
    }
}
