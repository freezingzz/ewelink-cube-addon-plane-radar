# Data sources and credits · 数据来源与署名

- **[adsb.fi](https://adsb.fi/)** provides flight observations via its [public API](https://github.com/adsbfi/opendata). Personal, non-commercial use only. Coverage and latency vary. 航班数据仅供个人非商业使用，覆盖和时效会变化。
- **[OurAirports](https://ourairports.com/data/)** publishes public-domain airport and runway files. `tools/airports.py` builds the bundled index from those files. 本地机场和跑道索引由 OurAirports 的公共领域数据生成。
- **[Open-Meteo](https://open-meteo.com/en/docs/geocoding-api)** provides place search using [GeoNames](https://www.geonames.org/) data. 地名搜索由 Open-Meteo 提供，数据来自 GeoNames。
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/). The browser loads tiles on demand. 地图由浏览器按需加载，版权归 OpenStreetMap 贡献者所有。
- **[Leaflet 1.9.4](https://github.com/Leaflet/Leaflet/blob/v1.9.4/LICENSE)** renders the map under the BSD 2-Clause license. Its license is included in `node_modules/leaflet/LICENSE` after installation and in the container. 地图库的许可证随依赖安装并保留在镜像内。
- The [OpenNextion ESP32 Plane Radar example](https://github.com/OpenNextion/OpenNextion-Example-ESP32-Plane-Radar) inspired the idea of a compact flight display. 小屏雷达的展示思路参考了 OpenNextion 的示例项目。

The screenshots use synthetic flights. The third-party terms above apply to the respective services, data and dependencies. 截图中的航班为模拟数据。上列条款分别适用于相应的服务、数据和依赖。
