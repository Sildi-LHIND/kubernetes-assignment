package com.example.kubernetes_assignment_backend.service;

import java.time.Instant;
import java.util.List;

import com.example.kubernetes_assignment_backend.dto.CreateOrderRequest;
import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;
import com.example.kubernetes_assignment_backend.repository.OrderRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderService {

	private final OrderRepository orderRepository;

	public OrderService(OrderRepository orderRepository) {
		this.orderRepository = orderRepository;
	}

	public Order create(CreateOrderRequest request) {
		if (request == null || request.product() == null || request.product().isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product is required.");
		}
		if (request.product().length() > 200) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product must be 200 characters or fewer.");
		}
		if (request.quantity() == null || request.quantity() < 1) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Quantity must be a whole number greater than zero.");
		}

		Order order = new Order();
		order.setProduct(request.product().trim());
		order.setQuantity(request.quantity());
		order.setStatus(OrderStatus.PENDING);
		order.setCreatedAt(Instant.now());
		return orderRepository.save(order);
	}

	public List<Order> findAll() {
		return orderRepository.findAllByOrderByCreatedAtDesc();
	}
}
