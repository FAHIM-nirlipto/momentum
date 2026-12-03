package com.momentum.planning;

import com.momentum.common.ApiResponse;
import com.momentum.planning.PlanningDtos.BlockRequest;
import com.momentum.planning.PlanningDtos.BlockStatusRequest;
import com.momentum.planning.PlanningDtos.PlanRequest;
import com.momentum.planning.PlanningDtos.TaskRequest;
import com.momentum.planning.PlanningDtos.TaskStatusRequest;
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

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class PlanningController {

    private final TaskService tasks;
    private final PlanService plans;
    private final SettingsService settings;

    public PlanningController(TaskService tasks, PlanService plans, SettingsService settings) {
        this.tasks = tasks;
        this.plans = plans;
        this.settings = settings;
    }

    @GetMapping("/tasks")
    public ApiResponse<List<Map<String, Object>>> list(@RequestParam(defaultValue = "OPEN") String view,
                                                       @RequestParam(required = false) String goalId) {
        return ApiResponse.of(tasks.list(CurrentUser.requireId(), view, goalId, null));
    }

    @PostMapping("/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> create(@Valid @RequestBody TaskRequest r) {
        return ApiResponse.of(tasks.create(CurrentUser.requireId(), r));
    }

    @GetMapping("/tasks/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(tasks.get(CurrentUser.requireId(), id));
    }

    @PutMapping("/tasks/{id}")
    public ApiResponse<Map<String, Object>> update(@PathVariable String id, @Valid @RequestBody TaskRequest r) {
        return ApiResponse.of(tasks.update(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/tasks/{id}/status")
    public ApiResponse<Map<String, Object>> status(@PathVariable String id, @Valid @RequestBody TaskStatusRequest r) {
        return ApiResponse.of(tasks.setStatus(CurrentUser.requireId(), id, r.status()));
    }

    @DeleteMapping("/tasks/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        tasks.delete(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/plans/today")
    public ApiResponse<Map<String, Object>> today() {
        String uid = CurrentUser.requireId();
        return ApiResponse.of(plans.day(uid, settings.today(uid)));
    }

    @GetMapping("/plans/now")
    public ApiResponse<Map<String, Object>> now() {
        return ApiResponse.of(plans.now(CurrentUser.requireId()));
    }

    @GetMapping("/plans/day/{date}")
    public ApiResponse<Map<String, Object>> day(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(plans.day(CurrentUser.requireId(), date));
    }

    @PutMapping("/plans/day/{date}")
    public ApiResponse<Map<String, Object>> save(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                 @RequestParam(defaultValue = "false") boolean commit,
                                                 @Valid @RequestBody PlanRequest r) {
        return ApiResponse.of(plans.savePlan(CurrentUser.requireId(), date, r, commit));
    }

    @PostMapping("/plans/day/{date}/draft")
    public ApiResponse<Map<String, Object>> draft(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.of(plans.draft(CurrentUser.requireId(), date));
    }

    @PostMapping("/plans/day/{date}/blocks")
    public ApiResponse<Map<String, Object>> addBlock(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                     @Valid @RequestBody BlockRequest r) {
        return ApiResponse.of(plans.addBlock(CurrentUser.requireId(), date, r));
    }

    @PutMapping("/plans/blocks/{id}")
    public ApiResponse<Map<String, Object>> updateBlock(@PathVariable String id, @Valid @RequestBody BlockRequest r) {
        return ApiResponse.of(plans.updateBlock(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/plans/blocks/{id}/status")
    public ApiResponse<Map<String, Object>> blockStatus(@PathVariable String id, @Valid @RequestBody BlockStatusRequest r) {
        return ApiResponse.of(plans.setBlockStatus(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/plans/blocks/{id}")
    public ApiResponse<Map<String, Object>> deleteBlock(@PathVariable String id) {
        return ApiResponse.of(plans.deleteBlock(CurrentUser.requireId(), id));
    }
}
