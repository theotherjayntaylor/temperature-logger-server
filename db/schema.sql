/*M!999999\- enable the sandbox mode */ 
-- MariaDB dump 10.19-11.7.2-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: greenhouse_data
-- ------------------------------------------------------
-- Server version	11.8.9-MariaDB-0+deb13u1 from Debian

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;

--
-- Table structure for table `notification_config`
--

DROP TABLE IF EXISTS `notification_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_config` (
  `id` tinyint(4) NOT NULL DEFAULT 1,
  `inactivity_hours` int(11) NOT NULL,
  `smtp_server` varchar(255) NOT NULL,
  `smtp_port` int(11) NOT NULL,
  `smtp_user` varchar(255) NOT NULL,
  `smtp_password` varchar(512) NOT NULL,
  `recipient_email` varchar(255) NOT NULL,
  `reset_alerts_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `inactivity_alerts_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `recovery_alerts_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `low_battery_alerts_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `weak_signal_alerts_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `last_send_error` text DEFAULT NULL,
  `last_send_error_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `notification_config_single_row` CHECK (`id` = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `device_health`
--

DROP TABLE IF EXISTS `device_health`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `device_health` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reason_id` tinyint(4) DEFAULT NULL,
  `reported_time` datetime DEFAULT NULL,
  `rssi` smallint(6) DEFAULT NULL,
  `battery_resting_millivolts` smallint(6) DEFAULT NULL,
  `battery_under_load_millivolts` smallint(6) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sensor_id_to_name`
--

DROP TABLE IF EXISTS `sensor_id_to_name`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sensor_id_to_name` (
  `sensor_id` varchar(16) NOT NULL,
  `sensor_name` varchar(50) DEFAULT NULL,
  `color` varchar(7) DEFAULT NULL,
  `replaces_sensor_id` varchar(16) DEFAULT NULL,
  PRIMARY KEY (`sensor_id`),
  UNIQUE KEY `sensor_id_to_name_unique` (`sensor_name`),
  UNIQUE KEY `sensor_id_to_name_color_unique` (`color`),
  KEY `sensor_id_to_name_replaces_idx` (`replaces_sensor_id`),
  CONSTRAINT `sensor_id_to_name_replaces_fk` FOREIGN KEY (`replaces_sensor_id`) REFERENCES `sensor_id_to_name` (`sensor_id`),
  CONSTRAINT `sensor_id_to_name_no_self_replace` CHECK (`replaces_sensor_id` is null or `replaces_sensor_id` <> `sensor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `temperature_data`
--

DROP TABLE IF EXISTS `temperature_data`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `temperature_data` (
  `approx_time` datetime DEFAULT NULL,
  `sensor_id` varchar(16) DEFAULT NULL,
  `value` decimal(5,2) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping routines for database 'greenhouse_data'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

-- Dump completed on 2026-12-07 12:08:26
