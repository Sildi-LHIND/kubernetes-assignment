package com.example.kubernetes_assignment_backend.config;

import com.example.kubernetes_assignment_backend.messaging.OrderParkingLotRecoverer;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.rabbit.config.RetryInterceptorBuilder;
import org.springframework.amqp.rabbit.config.SimpleRabbitListenerContainerFactory;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.retry.MessageRecoverer;
import org.springframework.boot.rabbitmq.autoconfigure.SimpleRabbitListenerContainerFactoryConfigurer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OrderQueueConfiguration {

	public static final String ORDERS_EXCHANGE = "orders.exchange";
	public static final String ORDERS_QUEUE = "orders.queue";
	public static final String ORDERS_ROUTING_KEY = "orders.created";
	public static final String PARKING_EXCHANGE = "orders.parking.exchange";
	public static final String PARKED_ORDERS_QUEUE = "orders.parked";
	public static final String PARKED_ROUTING_KEY = "orders.parked";

	@Bean
	DirectExchange ordersExchange() {
		return new DirectExchange(ORDERS_EXCHANGE);
	}

	@Bean
	DirectExchange parkingExchange() {
		return new DirectExchange(PARKING_EXCHANGE);
	}

	@Bean
	Queue ordersQueue() {
		return QueueBuilder.durable(ORDERS_QUEUE)
				.deadLetterExchange(PARKING_EXCHANGE)
				.deadLetterRoutingKey(PARKED_ROUTING_KEY)
				.build();
	}

	@Bean
	Queue parkedOrdersQueue() {
		return QueueBuilder.durable(PARKED_ORDERS_QUEUE).build();
	}

	@Bean
	Binding ordersBinding() {
		return BindingBuilder.bind(ordersQueue())
				.to(ordersExchange())
				.with(ORDERS_ROUTING_KEY);
	}

	@Bean
	Binding parkedOrdersBinding() {
		return BindingBuilder.bind(parkedOrdersQueue())
				.to(parkingExchange())
				.with(PARKED_ROUTING_KEY);
	}

	@Bean
	SimpleRabbitListenerContainerFactory rabbitListenerContainerFactory(
			ConnectionFactory connectionFactory,
			SimpleRabbitListenerContainerFactoryConfigurer configurer,
			MessageRecoverer orderParkingLotRecoverer) {
		SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
		configurer.configure(factory, connectionFactory);
		factory.setConcurrentConsumers(2);
		factory.setMaxConcurrentConsumers(4);
		factory.setPrefetchCount(1);
		factory.setDefaultRequeueRejected(false);
		factory.setAdviceChain(RetryInterceptorBuilder.stateless()
				.maxRetries(3)
				.backOffOptions(1000, 2.0, 5000)
				.recoverer(orderParkingLotRecoverer)
				.build());
		return factory;
	}
}
