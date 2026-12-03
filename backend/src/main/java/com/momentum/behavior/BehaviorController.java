package com.momentum.behavior;

import com.momentum.behavior.BehaviorDtos.EventRequest;
import com.momentum.behavior.BehaviorDtos.PlanRequest;
import com.momentum.behavior.BehaviorDtos.ReplacementRequest;
import com.momentum.behavior.BehaviorDtos.StatusRequest;
import com.momentum.behavior.BehaviorDtos.TriggerRequest;
import com.momentum.common.ApiResponse;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/behavior")
public class BehaviorController {

    private final BehaviorService service;

    public BehaviorController(BehaviorService service) {
        this.service = service;
    }

    @GetMapping("/steps")
    public ApiResponse<List<Map<String, Object>>> steps() {
        return ApiResponse.of(BehaviorService.STEPS);
    }

    @GetMapping("/plans")
    public ApiResponse<List<Map<String, Object>>> list() {
        return ApiResponse.of(service.list(CurrentUser.requireId()));
    }

    @PostMapping("/plans")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> create(@Valid @RequestBody PlanRequest r) {
        return ApiResponse.of(service.create(CurrentUser.requireId(), r));
    }

    @GetMapping("/plans/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(service.get(CurrentUser.requireId(), id));
    }

    @PutMapping("/plans/{id}")
    public ApiResponse<Map<String, Object>> update(@PathVariable String id, @Valid @RequestBody PlanRequest r) {
        return ApiResponse.of(service.update(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/plans/{id}/status")
    public ApiResponse<Map<String, Object>> status(@PathVariable String id, @Valid @RequestBody StatusRequest r) {
        return ApiResponse.of(service.setStatus(CurrentUser.requireId(), id, r.status()));
    }

    @PostMapping("/plans/{id}/triggers")
    public ApiResponse<Map<String, Object>> addTrigger(@PathVariable String id, @Valid @RequestBody TriggerRequest r) {
        return ApiResponse.of(service.addTrigger(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/triggers/{id}")
    public ApiResponse<Map<String, Object>> deleteTrigger(@PathVariable String id) {
        return ApiResponse.of(service.deleteTrigger(CurrentUser.requireId(), id));
    }

    @PostMapping("/plans/{id}/replacements")
    public ApiResponse<Map<String, Object>> addReplacement(@PathVariable String id, @Valid @RequestBody ReplacementRequest r) {
        return ApiResponse.of(service.addReplacement(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/replacements/{id}")
    public ApiResponse<Map<String, Object>> deleteReplacement(@PathVariable String id) {
        return ApiResponse.of(service.deleteReplacement(CurrentUser.requireId(), id));
    }

    @PostMapping("/plans/{id}/actions")
    public ApiResponse<Map<String, Object>> addAction(@PathVariable String id, @Valid @RequestBody BehaviorDtos.ActionRequest r) {
        return ApiResponse.of(service.addAction(CurrentUser.requireId(), id, r.description()));
    }

    @PostMapping("/actions/{id}/done")
    public ApiResponse<Map<String, Object>> actionDone(@PathVariable String id, @RequestBody BehaviorDtos.ActionDoneRequest r) {
        return ApiResponse.of(service.setActionDone(CurrentUser.requireId(), id, r.done()));
    }

    @DeleteMapping("/actions/{id}")
    public ApiResponse<Map<String, Object>> deleteAction(@PathVariable String id) {
        return ApiResponse.of(service.deleteAction(CurrentUser.requireId(), id));
    }

    @PostMapping("/plans/{id}/events")
    public ApiResponse<Map<String, Object>> event(@PathVariable String id, @Valid @RequestBody EventRequest r) {
        return ApiResponse.of(service.recordEvent(CurrentUser.requireId(), id, r));
    }
}
