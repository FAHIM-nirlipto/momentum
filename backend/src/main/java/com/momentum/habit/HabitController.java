package com.momentum.habit;

import com.momentum.common.ApiResponse;
import com.momentum.habit.HabitDtos.HabitRequest;
import com.momentum.habit.HabitDtos.LogRequest;
import com.momentum.habit.HabitDtos.StatusRequest;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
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

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/habits")
public class HabitController {

    private final HabitService habits;

    public HabitController(HabitService habits) {
        this.habits = habits;
    }

    @GetMapping
    public ApiResponse<Map<String, Object>> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return ApiResponse.of(habits.list(CurrentUser.requireId(), includeArchived));
    }

    @GetMapping("/analytics")
    public ApiResponse<Map<String, Object>> analytics(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.of(habits.analytics(CurrentUser.requireId(), Math.max(7, Math.min(days, 365))));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> create(@Valid @RequestBody HabitRequest r) {
        return ApiResponse.of(habits.create(CurrentUser.requireId(), r));
    }

    @GetMapping("/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(habits.get(CurrentUser.requireId(), id));
    }

    @PutMapping("/{id}")
    public ApiResponse<Map<String, Object>> update(@PathVariable String id, @Valid @RequestBody HabitRequest r) {
        return ApiResponse.of(habits.update(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/{id}/status")
    public ApiResponse<Map<String, Object>> status(@PathVariable String id, @Valid @RequestBody StatusRequest r) {
        return ApiResponse.of(habits.setStatus(CurrentUser.requireId(), id, r.status()));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Map<String, Object>> archive(@PathVariable String id) {
        return ApiResponse.of(habits.setStatus(CurrentUser.requireId(), id, "ARCHIVED"));
    }

    @PostMapping("/{id}/logs")
    public ApiResponse<Map<String, Object>> log(@PathVariable String id, @Valid @RequestBody LogRequest r) {
        return ApiResponse.of(habits.log(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/{id}/automaticity")
    public ApiResponse<Map<String, Object>> automaticity(@PathVariable String id, @Valid @RequestBody HabitDtos.AutomaticityRequest r) {
        return ApiResponse.of(habits.checkAutomaticity(CurrentUser.requireId(), id, r.answers()));
    }

    @DeleteMapping("/{id}/logs/{date}")
    public ApiResponse<Map<String, Object>> deleteLog(@PathVariable String id,
                                                      @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(habits.deleteLog(CurrentUser.requireId(), id, date));
    }
}
