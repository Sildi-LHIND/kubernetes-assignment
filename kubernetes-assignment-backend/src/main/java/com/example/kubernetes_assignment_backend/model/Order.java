package com.example.kubernetes_assignment_backend.model;

import java.time.Instant;

import lombok.Data;
import lombok.NoArgsConstructor;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "orders")
@Data
@NoArgsConstructor
public class Order {

	@Id
	private String id;
	private String product;
	private int quantity;
	private OrderStatus status = OrderStatus.PENDING;
	private Instant createdAt = Instant.now();
	private Instant publishedAt;
	private Instant completedAt;
	private String failureReason;
}
