package com.example.kubernetes_assignment_backend.dto;

import java.time.Instant;

import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;

public record OrderResponse(
		String id,
		String product,
		int quantity,
		OrderStatus status,
		Instant createdAt,
		String failureReason) {

	public static OrderResponse from(Order order) {
		return new OrderResponse(
				order.getId(),
				order.getProduct(),
				order.getQuantity(),
				order.getStatus(),
				order.getCreatedAt(),
				order.getFailureReason());
	}
}
