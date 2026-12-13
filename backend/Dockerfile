# Multi-stage Dockerfile for Bantler Backend (Java 25 + Spring Boot 3.5.12)
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app

COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src src
RUN mvn package -DskipTests -B

FROM eclipse-temurin:25-jre
WORKDIR /app

RUN groupadd --system bantler && useradd --system --gid bantler bantler
COPY --from=build /app/target/*.jar app.jar
RUN chown bantler:bantler app.jar

USER bantler
EXPOSE 8080

ENV SPRING_PROFILES_ACTIVE=prod
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60.0", "-Xss512k", "-jar", "app.jar"]
