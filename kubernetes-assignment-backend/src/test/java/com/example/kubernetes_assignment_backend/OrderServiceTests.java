package com.example.kubernetes_assignment_backend;

import com.example.kubernetes_assignment_backend.dto.CreateOrderRequest;
import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;
import com.example.kubernetes_assignment_backend.repository.OrderRepository;
import com.example.kubernetes_assignment_backend.service.OrderService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class OrderServiceTests {

	@Mock
	private OrderRepository orderRepository;

	@InjectMocks
	private OrderService orderService;

	@Test
	void createsPendingOrder() {
		when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

		Order order = orderService.create(new CreateOrderRequest("Canvas bag", 2));

		assertEquals("Intentional pipeline failure", order.getProduct());
		assertEquals(2, order.getQuantity());
		assertEquals(OrderStatus.PENDING, order.getStatus());
	}

	@Test
	void rejectsInvalidQuantity() {
		assertThrows(
				ResponseStatusException.class,
				() -> orderService.create(new CreateOrderRequest("Canvas bag", 0)));
	}
}
