package com.example.kubernetes_assignment_backend.controller;

import java.util.List;

import com.example.kubernetes_assignment_backend.dto.CreateOrderRequest;
import com.example.kubernetes_assignment_backend.dto.OrderResponse;
import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.service.OrderService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

	private final OrderService orderService;

	public OrderController(OrderService orderService) {
		this.orderService = orderService;
	}

	@GetMapping
	public List<OrderResponse> listOrders() {
		return orderService.findAll().stream()
				.map(OrderResponse::from)
				.toList();
	}

	@PostMapping
	public ResponseEntity<OrderResponse> createOrder(@RequestBody CreateOrderRequest request) {
		Order order = orderService.create(request);
		return ResponseEntity.status(HttpStatus.CREATED).body(OrderResponse.from(order));
	}
}
