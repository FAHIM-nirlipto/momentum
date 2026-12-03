# Multi-stage build: Maven + JDK 21 to build, JRE 21 to run (non-root).
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:21-jre
RUN useradd --system --create-home momentum
WORKDIR /app
COPY --from=build /src/target/momentum-backend-*.jar app.jar
USER momentum
EXPOSE 8096
ENV JAVA_OPTS="-Xmx768m"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
