package com.bantler.domain.repository;

import com.bantler.domain.entity.SimulatorStateEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SimulatorStateRepository extends JpaRepository<SimulatorStateEntity, String> {
}
