package com.example.kubernetes_assignment_backend.repository;

import java.util.List;

import com.example.kubernetes_assignment_backend.model.Order;

import org.springframework.data.mongodb.repository.MongoRepository;

public interface OrderRepository extends MongoRepository<Order, String> {

	List<Order> findAllByOrderByCreatedAtDesc();

	List<Order> findTop100ByPublishedAtIsNullOrderByCreatedAtAsc();
}
