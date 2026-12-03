package com.momentum.goal;

import com.momentum.common.ApiResponse;
import com.momentum.goal.GoalDtos.DependencyRequest;
import com.momentum.goal.GoalDtos.GoalRequest;
import com.momentum.goal.GoalDtos.MilestoneRequest;
import com.momentum.goal.GoalDtos.ReviewRequest;
import com.momentum.goal.GoalDtos.StatusRequest;
import com.momentum.goal.GoalDtos.ToggleRequest;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/goals")
public class GoalController {

    private final GoalService goals;

    public GoalController(GoalService goals) {
        this.goals = goals;
    }

    @GetMapping
    public ApiResponse<Map<String, Object>> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return ApiResponse.of(goals.list(CurrentUser.requireId(), includeArchived));
    }

    @GetMapping("/tree")
    public ApiResponse<List<Map<String, Object>>> tree() {
        return ApiResponse.of(goals.tree(CurrentUser.requireId()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> create(@Valid @RequestBody GoalRequest r) {
        return ApiResponse.of(goals.create(CurrentUser.requireId(), r));
    }

    @GetMapping("/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(goals.get(CurrentUser.requireId(), id));
    }

    @PutMapping("/{id}")
    public ApiResponse<Map<String, Object>> update(@PathVariable String id, @Valid @RequestBody GoalRequest r) {
        return ApiResponse.of(goals.update(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/{id}/status")
    public ApiResponse<Map<String, Object>> status(@PathVariable String id, @Valid @RequestBody StatusRequest r) {
        return ApiResponse.of(goals.setStatus(CurrentUser.requireId(), id, r.status()));
    }

    /** Soft delete: archives the goal (history is kept; "erase my records" removes everything). */
    @DeleteMapping("/{id}")
    public ApiResponse<Map<String, Object>> archive(@PathVariable String id) {
        return ApiResponse.of(goals.setStatus(CurrentUser.requireId(), id, "ARCHIVED"));
    }

    @PostMapping("/{id}/milestones")
    public ApiResponse<Map<String, Object>> addMilestone(@PathVariable String id, @Valid @RequestBody MilestoneRequest r) {
        return ApiResponse.of(goals.addMilestone(CurrentUser.requireId(), id, r));
    }

    @PutMapping("/milestones/{milestoneId}")
    public ApiResponse<Map<String, Object>> updateMilestone(@PathVariable String milestoneId, @Valid @RequestBody MilestoneRequest r) {
        return ApiResponse.of(goals.updateMilestone(CurrentUser.requireId(), milestoneId, r));
    }

    @PostMapping("/milestones/{milestoneId}/done")
    public ApiResponse<Map<String, Object>> toggleMilestone(@PathVariable String milestoneId, @RequestBody ToggleRequest r) {
        return ApiResponse.of(goals.toggleMilestone(CurrentUser.requireId(), milestoneId, r.done()));
    }

    @DeleteMapping("/milestones/{milestoneId}")
    public ApiResponse<Map<String, Object>> deleteMilestone(@PathVariable String milestoneId) {
        return ApiResponse.of(goals.deleteMilestone(CurrentUser.requireId(), milestoneId));
    }

    @PostMapping("/{id}/dependencies")
    public ApiResponse<Map<String, Object>> addDependency(@PathVariable String id, @Valid @RequestBody DependencyRequest r) {
        return ApiResponse.of(goals.addDependency(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/{id}/dependencies/{dependsOnId}")
    public ApiResponse<Map<String, Object>> removeDependency(@PathVariable String id, @PathVariable String dependsOnId) {
        return ApiResponse.of(goals.removeDependency(CurrentUser.requireId(), id, dependsOnId));
    }

    @PostMapping("/{id}/reviews")
    public ApiResponse<Map<String, Object>> review(@PathVariable String id, @Valid @RequestBody ReviewRequest r) {
        return ApiResponse.of(goals.addReview(CurrentUser.requireId(), id, r));
    }
}
