package com.momentum.user.repository;

import com.momentum.user.domain.AccountStatus;
import com.momentum.user.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByUsername(String username);

    Optional<User> findByEmailNormalized(String emailNormalized);

    boolean existsByUsername(String username);

    boolean existsByEmailNormalized(String emailNormalized);

    @Query("select u.status from User u where u.id = :id")
    Optional<AccountStatus> findStatusById(@Param("id") String id);

    @Query("select u.id from User u where u.status = com.momentum.user.domain.AccountStatus.ACTIVE")
    List<String> findActiveIds();
}