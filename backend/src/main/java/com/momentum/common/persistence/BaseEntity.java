package com.momentum.common.persistence;

import com.momentum.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Transient;
import org.springframework.data.domain.Persistable;

import java.util.Objects;

/**
 * Base for entities with application-assigned UUID string ids. Implements {@link Persistable} so that
 * {@code save()} on a new entity performs a plain INSERT instead of a SELECT + merge.
 */
@MappedSuperclass
public abstract class BaseEntity implements Persistable<String> {

    @Id
    @Column(name = "ID", length = 36, nullable = false, updatable = false)
    private String id = Ids.newId();

    @Transient
    private boolean isNew = true;

    @Override
    public String getId() {
        return id;
    }

    protected void setId(String id) {
        this.id = id;
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    @PostLoad
    @PostPersist
    void markNotNew() {
        this.isNew = false;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (o == null || org.hibernate.Hibernate.getClass(this) != org.hibernate.Hibernate.getClass(o)) {
            return false;
        }
        return Objects.equals(id, ((BaseEntity) o).id);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(id);
    }
}
