FROM maven:3.9.16-eclipse-temurin-21-noble AS builder

WORKDIR /app

COPY pom.xml ./

# Resolve dependencies for build caching
RUN mvn -B -ntp dependency:go-offline

COPY src src


RUN mvn -B -ntp clean package


FROM eclipse-temurin:21-jre-noble AS runtime

COPY --from=builder --chown=10001:10001 /app/target/payment-service-1.0.0.jar /payment-service.jar

USER 10001:10001

EXPOSE 5004

ENTRYPOINT ["java", "-jar", "/payment-service.jar"]

