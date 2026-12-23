package com.example.kubernetes_assignment_backend;

import java.time.Instant;

public record OrderResponse(
		String id,
		String product,
		int quantity,
		OrderStatus status,
		Instant createdAt,
		String failureReason) {

	static OrderResponse from(Order order) {
		return new OrderResponse(
				order.getId(),
				order.getProduct(),
				order.getQuantity(),
				order.getStatus(),
				order.getCreatedAt(),
				order.getFailureReason());
	}
}
