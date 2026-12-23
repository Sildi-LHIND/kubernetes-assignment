package com.example.kubernetes_assignment_backend;

import java.util.List;

import org.springframework.data.mongodb.repository.MongoRepository;

public interface OrderRepository extends MongoRepository<Order, String> {

	List<Order> findAllByOrderByCreatedAtDesc();

	List<Order> findTop100ByPublishedAtIsNullOrderByCreatedAtAsc();
}
