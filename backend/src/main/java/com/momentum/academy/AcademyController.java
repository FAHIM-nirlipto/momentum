package com.momentum.academy;

import com.momentum.academy.AcademyDtos.AssessmentRequest;
import com.momentum.academy.AcademyDtos.ItemRequest;
import com.momentum.academy.AcademyDtos.ItemStatusRequest;
import com.momentum.academy.AcademyDtos.ModuleRequest;
import com.momentum.academy.AcademyDtos.PathRequest;
import com.momentum.academy.AcademyDtos.PathUpdateRequest;
import com.momentum.academy.AcademyDtos.SessionRequest;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/academy")
public class AcademyController {

    private final AcademyService academy;

    public AcademyController(AcademyService academy) {
        this.academy = academy;
    }

    @GetMapping("/tracks")
    public ApiResponse<List<Map<String, Object>>> tracks() {
        return ApiResponse.of(academy.tracks());
    }

    @GetMapping("/tracks/{code}")
    public ApiResponse<Map<String, Object>> track(@PathVariable String code) {
        return ApiResponse.of(academy.track(code));
    }

    @GetMapping("/paths")
    public ApiResponse<List<Map<String, Object>>> paths() {
        return ApiResponse.of(academy.paths(CurrentUser.requireId()));
    }

    @PostMapping("/paths")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> createPath(@Valid @RequestBody PathRequest r) {
        return ApiResponse.of(academy.createPath(CurrentUser.requireId(), r));
    }

    @GetMapping("/paths/{id}")
    public ApiResponse<Map<String, Object>> path(@PathVariable String id) {
        return ApiResponse.of(academy.path(CurrentUser.requireId(), id));
    }

    @PutMapping("/paths/{id}")
    public ApiResponse<Map<String, Object>> updatePath(@PathVariable String id, @Valid @RequestBody PathUpdateRequest r) {
        return ApiResponse.of(academy.updatePath(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/paths/{id}/modules")
    public ApiResponse<Map<String, Object>> addModule(@PathVariable String id, @Valid @RequestBody ModuleRequest r) {
        return ApiResponse.of(academy.addModule(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/paths/{id}/sessions")
    public ApiResponse<Map<String, Object>> addSession(@PathVariable String id, @Valid @RequestBody SessionRequest r) {
        return ApiResponse.of(academy.addSession(CurrentUser.requireId(), id, r));
    }

    @PutMapping("/modules/{id}")
    public ApiResponse<Map<String, Object>> updateModule(@PathVariable String id, @Valid @RequestBody ModuleRequest r) {
        return ApiResponse.of(academy.updateModule(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/modules/{id}")
    public ApiResponse<Map<String, Object>> deleteModule(@PathVariable String id) {
        return ApiResponse.of(academy.deleteModule(CurrentUser.requireId(), id));
    }

    @PostMapping("/modules/{id}/items")
    public ApiResponse<Map<String, Object>> addItem(@PathVariable String id, @Valid @RequestBody ItemRequest r) {
        return ApiResponse.of(academy.addItem(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/modules/{id}/assessments")
    public ApiResponse<Map<String, Object>> assess(@PathVariable String id, @Valid @RequestBody AssessmentRequest r) {
        return ApiResponse.of(academy.assess(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/modules/{id}/quiz")
    public ApiResponse<Map<String, Object>> quiz(@PathVariable String id) {
        return ApiResponse.of(academy.quiz(CurrentUser.requireId(), id));
    }

    @PutMapping("/items/{id}")
    public ApiResponse<Map<String, Object>> updateItem(@PathVariable String id, @Valid @RequestBody ItemRequest r) {
        return ApiResponse.of(academy.updateItem(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/items/{id}/status")
    public ApiResponse<Map<String, Object>> itemStatus(@PathVariable String id, @Valid @RequestBody ItemStatusRequest r) {
        return ApiResponse.of(academy.setItemStatus(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/items/{id}")
    public ApiResponse<Map<String, Object>> deleteItem(@PathVariable String id) {
        return ApiResponse.of(academy.deleteItem(CurrentUser.requireId(), id));
    }

    @GetMapping("/reviews")
    public ApiResponse<Map<String, Object>> reviews() {
        return ApiResponse.of(academy.reviews(CurrentUser.requireId()));
    }

    @PostMapping("/reviews/{id}")
    public ApiResponse<Map<String, Object>> completeReview(@PathVariable String id, @Valid @RequestBody AcademyDtos.ReviewRequest r) {
        return ApiResponse.of(academy.completeReview(CurrentUser.requireId(), id, r.recall()));
    }

    @GetMapping("/analytics")
    public ApiResponse<Map<String, Object>> analytics(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.of(academy.analytics(CurrentUser.requireId(), Math.max(7, Math.min(days, 365))));
    }
}
