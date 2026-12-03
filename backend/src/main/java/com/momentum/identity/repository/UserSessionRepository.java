package com.momentum.identity.repository;

import com.momentum.identity.domain.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {

    Optional<UserSession> findByTokenHash(String tokenHash);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update UserSession s set s.revoked = true, s.revokedReason = :reason where s.familyId = :familyId and s.revoked = false")
    int revokeFamily(@Param("familyId") String familyId, @Param("reason") String reason);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update UserSession s set s.revoked = true, s.revokedReason = :reason where s.userId = :userId and s.revoked = false")
    int revokeAllForUser(@Param("userId") String userId, @Param("reason") String reason);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update UserSession s set s.revoked = true, s.revokedReason = :reason
            where s.userId = :userId and s.revoked = false and s.familyId <> :keepFamily""")
    int revokeOthers(@Param("userId") String userId, @Param("keepFamily") String keepFamily, @Param("reason") String reason);
}
