package com.momentum.social;

import com.momentum.common.ApiResponse;
import com.momentum.security.CurrentUser;
import com.momentum.social.GroupDtos.ChallengeRequest;
import com.momentum.social.GroupDtos.CheerRequest;
import com.momentum.social.GroupDtos.GroupRequest;
import com.momentum.social.GroupDtos.JoinChallengeRequest;
import com.momentum.social.GroupDtos.JoinRequest;
import com.momentum.social.GroupDtos.PostRequest;
import com.momentum.social.GroupDtos.SharingRequest;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/groups")
public class GroupController {

    private final GroupService groups;

    public GroupController(GroupService groups) {
        this.groups = groups;
    }

    @GetMapping
    public ApiResponse<List<Map<String, Object>>> mine() {
        return ApiResponse.of(groups.mine(CurrentUser.requireId()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Map<String, Object>> create(@Valid @RequestBody GroupRequest r) {
        return ApiResponse.of(groups.create(CurrentUser.requireId(), r));
    }

    @PostMapping("/join")
    public ApiResponse<Map<String, Object>> join(@Valid @RequestBody JoinRequest r) {
        return ApiResponse.of(groups.join(CurrentUser.requireId(), r.inviteCode()));
    }

    @GetMapping("/{id}")
    public ApiResponse<Map<String, Object>> get(@PathVariable String id) {
        return ApiResponse.of(groups.get(CurrentUser.requireId(), id));
    }

    @PutMapping("/{id}/sharing")
    public ApiResponse<Map<String, Object>> sharing(@PathVariable String id, @Valid @RequestBody SharingRequest r) {
        return ApiResponse.of(groups.sharing(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/{id}/posts")
    public ApiResponse<Map<String, Object>> post(@PathVariable String id, @Valid @RequestBody PostRequest r) {
        return ApiResponse.of(groups.post(CurrentUser.requireId(), id, r));
    }

    @DeleteMapping("/posts/{postId}")
    public ApiResponse<Map<String, Object>> deletePost(@PathVariable String postId) {
        return ApiResponse.of(groups.deletePost(CurrentUser.requireId(), postId));
    }

    @PostMapping("/{id}/challenges")
    public ApiResponse<Map<String, Object>> challenge(@PathVariable String id, @Valid @RequestBody ChallengeRequest r) {
        return ApiResponse.of(groups.addChallenge(CurrentUser.requireId(), id, r));
    }

    @PostMapping("/challenges/{challengeId}/participation")
    public ApiResponse<Map<String, Object>> participate(@PathVariable String challengeId, @RequestBody JoinChallengeRequest r) {
        return ApiResponse.of(groups.joinChallenge(CurrentUser.requireId(), challengeId, r.join()));
    }

    @PostMapping("/{id}/invite-code")
    public ApiResponse<Map<String, Object>> regenerate(@PathVariable String id) {
        return ApiResponse.of(groups.regenerateCode(CurrentUser.requireId(), id));
    }

    @PostMapping("/{id}/cheer")
    public ResponseEntity<Void> cheer(@PathVariable String id, @Valid @RequestBody CheerRequest r) {
        groups.encourage(CurrentUser.requireId(), id, r.displayName());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/membership")
    public ResponseEntity<Void> leave(@PathVariable String id) {
        groups.leave(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }
}
