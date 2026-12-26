package com.example.kubernetes_assignment_backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;

import com.example.kubernetes_assignment_backend.config.WebConfiguration;

class WebConfigurationTests {

	@Test
	void allowsLoopbackOriginsOnDynamicPortsButRejectsOtherHosts() {
		ExposedCorsRegistry registry = new ExposedCorsRegistry();
		new WebConfiguration(new String[] { "http://localhost:5173", "http://localhost:4173" })
				.addCorsMappings(registry);

		CorsConfiguration configuration = registry.configurations().get("/api/**");

		assertEquals("http://127.0.0.1:61851", configuration.checkOrigin("http://127.0.0.1:61851"));
		assertEquals("http://localhost:61851", configuration.checkOrigin("http://localhost:61851"));
		assertNull(configuration.checkOrigin("https://example.com"));
	}

	private static class ExposedCorsRegistry extends CorsRegistry {
		Map<String, CorsConfiguration> configurations() {
			return getCorsConfigurations();
		}
	}
}
