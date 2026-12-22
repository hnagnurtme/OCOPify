---
id: mobile-home-hero-flash-sale-spacing
title: Ghép sát nền banner xanh và Flash Sale cam
status: Đã chốt
date: 2026-10-29
scope: src/features/home/components/hero-section.tsx
---

Theo yêu cầu người dùng, bỏ paddingBottom 8 của container HeroSection. Hai section đang là sibling liên tiếp trong HomeScreen nên bỏ padding này sẽ loại bỏ dải trắng giữa hai nền. Giữ nguyên padding nội dung bên trong mỗi khối. Không đổi API hoặc tương tác.
