package com.momentum.coach;

import com.momentum.coach.CoachDtos.ChatRequest;
import com.momentum.coach.CoachDtos.DecisionRequest;
import com.momentum.coach.CoachDtos.ExperimentRequest;
import com.momentum.coach.CoachDtos.FinishRequest;
import com.momentum.common.ApiResponse;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/coach")
public class CoachController {

    private final CoachService coach;

    public CoachController(CoachService coach) {
        this.coach = coach;
    }

    @GetMapping("/status")
    public ApiResponse<Map<String, Object>> status() {
        return ApiResponse.of(coach.status(CurrentUser.requireId()));
    }

    @GetMapping("/recommendations")
    public ApiResponse<List<Map<String, Object>>> recommendations(@RequestParam(defaultValue = "false") boolean all) {
        return ApiResponse.of(coach.recommendations(CurrentUser.requireId(), all));
    }

    @PostMapping("/recommendations/refresh")
    public ApiResponse<List<Map<String, Object>>> refresh() {
        return ApiResponse.of(coach.refresh(CurrentUser.requireId()));
    }

    @PostMapping("/recommendations/{id}/decision")
    public ApiResponse<Map<String, Object>> decide(@PathVariable String id, @Valid @RequestBody DecisionRequest r) {
        return ApiResponse.of(coach.decide(CurrentUser.requireId(), id, r.status()));
    }

    @PostMapping("/chat")
    public ApiResponse<Map<String, Object>> chat(@Valid @RequestBody ChatRequest r) {
        return ApiResponse.of(coach.chat(CurrentUser.requireId(), r));
    }

    @GetMapping("/conversations")
    public ApiResponse<List<Map<String, Object>>> conversations() {
        return ApiResponse.of(coach.conversations(CurrentUser.requireId()));
    }

    @GetMapping("/conversations/{id}")
    public ApiResponse<Map<String, Object>> conversation(@PathVariable String id) {
        return ApiResponse.of(coach.conversation(CurrentUser.requireId(), id));
    }

    @DeleteMapping("/conversations/{id}")
    public ResponseEntity<Void> deleteConversation(@PathVariable String id) {
        coach.deleteConversation(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/conversations")
    public ApiResponse<Map<String, Integer>> deleteAll() {
        return ApiResponse.of(Map.of("deleted", coach.deleteAllConversations(CurrentUser.requireId())));
    }

    @GetMapping("/experiments")
    public ApiResponse<List<Map<String, Object>>> experiments() {
        return ApiResponse.of(coach.experiments(CurrentUser.requireId()));
    }

    @PostMapping("/experiments")
    public ApiResponse<List<Map<String, Object>>> createExperiment(@Valid @RequestBody ExperimentRequest r) {
        return ApiResponse.of(coach.createExperiment(CurrentUser.requireId(), r));
    }

    @PostMapping("/experiments/{id}/finish")
    public ApiResponse<List<Map<String, Object>>> finish(@PathVariable String id, @Valid @RequestBody FinishRequest r) {
        return ApiResponse.of(coach.finishExperiment(CurrentUser.requireId(), id, r.note(), r.abandon()));
    }
}
