# Plane Radar for eWeLink CUBE · 飞行雷达

[English](#english) · [简体中文](#简体中文) · [Docker Hub](https://hub.docker.com/r/byteandscrew/ewelink-cube-addon-plane-radar) · [Releases](https://github.com/freezingzz/ewelink-cube-addon-plane-radar/releases) · [Changelog / 更新记录](CHANGELOG.md)

## English

Plane Radar is a community add-on for eWeLink CUBE. Put a live view of nearby aircraft on a wall tablet, or check which flight is passing overhead from your phone. It uses the public [adsb.fi](https://adsb.fi/) feed. You do not need a radio receiver, API key or command line.

<p>
  <img src="docs/images/6x4-en.png" width="54%" alt="6×4 CAST radar showing eight simulated aircraft and a list of the nearest three">
  <img src="docs/images/4x4-en.png" width="35%" alt="4×4 CAST radar showing the same eight simulated aircraft with one highlighted">
</p>

*Simulated traffic. Both CAST layouts plot all eight aircraft. The 6×4 layout lists the three nearest. The 4×4 layout shows one at a time, cycling through the nearest three every six seconds by default.*

The green aircraft matches the highlighted details. Read the callsign, aircraft type, altitude, ground speed, direction and horizontal distance from your saved centre. Direction uses the ground track when available, then heading. A dash means the source omitted a value. The callsign may differ from the flight number on a ticket.

**Before you start**

- You need a CUBE gateway with Docker / Add-on and Custom Cards, access to its web console and a browser on the same network. The add-on needs internet access to retrieve flights.
- **Use a trusted LAN only.** The settings page opens without a separate password. Anyone who can reach the port can view and change your centre and settings. Keep the port off the public internet.
- Flight data is for [personal, non-commercial use](https://github.com/adsbfi/opendata). Coverage and freshness vary. Use the display for interest only. Never rely on it for navigation or safety decisions.
- Already running the add-on? See [Upgrade from 0.1.0](#upgrade-from-010).

### Install in CUBE

In **Docker / Add-on**, search for `byteandscrew/ewelink-cube-addon-plane-radar`. Download **`0.1.1`** to pin this version or **`latest`** to get the current stable image. Both support Linux ARM64 and AMD64.

Under **Add-on → Volumes**, create a dedicated writable volume called `plane-radar-data`. If you are upgrading, select the existing Plane Radar volume. Return to the downloaded image, choose **Run** and expand **Optional settings**.

| Setting | Left or single field | Right field |
| --- | --- | --- |
| Network type | Select `bridge` | — |
| Port (TCP) | Host port — enter `3096` | Add-on port — enter `3096` |
| Volume | Host volume — select `plane-radar-data` | Add-on volume — enter `/data` |
| Show advanced settings | Leave off. No extra environment variables or privileged mode required. | — |

Use one port row and one volume row. Enter only digits in the port fields. You may choose a different host volume name. Keep the container path `/data`.

Click **Run**. On the same LAN, open `http://<CUBE-IP>:3096/`, replacing `<CUBE-IP>` with the gateway's local IP address. The management page should show **Plane Radar · v0.1.1**.

If another service uses port `3096`, change **only the host port** to a free number such as `13096`. Use that port in the management and CAST URLs. Keep the gateway URL unchanged.

### Pick one centre and confirm it

1. In **Radar centre**, search for an airport code such as `HEL`. Choose the airport from the results and start with a **15 km** radius. You can also search for a town, click **Choose on map** or drag the blue pin.
2. If the map does not load, expand **Enter coordinates**, paste `60.3179, 24.9496` and click **Use**. This example is Helsinki Airport. For other locations use latitude first, longitude second, in WGS84 decimal degrees. **Use my location** appears only when the browser supports location access in a secure context.
3. **Unsaved** means the pin is a draft. Press **Confirm and save** near the selection, or **Save settings** below **Filters & refresh**. Either button saves all current preferences. A new centre replaces the previous one for every display.
4. Wait for **Saved**. The preview should show aircraft or **No aircraft nearby**. Reload the page and expand **Radar centre** to check that the coordinates were retained. You can do this before connecting to CUBE.

<img src="docs/images/centre-en.png" width="560" alt="Helsinki Airport coordinates marked Unsaved with the Confirm and save button">

### Add the card to CUBE and CAST

Keep the CUBE console open in another tab. Expand **Connect to CUBE**. Suppose the gateway is at `192.168.1.10` and you kept the default port. Replace this example IP with yours.

| Field | Example | How to check |
| --- | --- | --- |
| Gateway URL | `http://192.168.1.10` | Opens the CUBE console. Keep its actual protocol and port, with no page path. |
| Add-on URL accessible from CAST | `http://192.168.1.10:3096` | Opens Plane Radar in the tablet's browser. Use the host port, and avoid `localhost` and the container's internal address. |

1. Click **Request access**. Approve the matching request in CUBE. Some gateways omit the add-on name, so initiate only one request at a time. Return to Plane Radar, click **Request access** again and then **Sync card**.
2. Open **Custom Cards** in CUBE. Refresh if needed and add **Plane Radar** to the home page. The **2×1** tile shows the nearest aircraft. Use **Settings** to edit preferences, **Save settings** to apply them and **‹ Radar** to return.
3. In the CAST editor, add **Plane Radar** from **Custom Cards**. Use the resize control at the bottom right of the card to select **6×4** or **4×4**. Set Pad and Phone layouts separately. Save, then reopen the dashboard from the CAST list to check playback.
4. CAST is read-only. Change the location or preferences in CUBE or the full management page. You can switch CAST size without changing the Web tile.

<img src="docs/images/web-en.png" width="368" alt="2×1 CUBE Web tile with simulated flight details and the Settings button">

### Tune the display

| Section | What to try |
| --- | --- |
| Radar centre | Pick a radius from 5 to 100 km. The management page lists all matching aircraft. |
| Display & units | Choose metric, imperial or aviation units. The same area stays covered. Toggle labels, rings, runway outlines and edge dots. Dots outside the circle indicate direction only and do not count toward the total. |
| Motion & rotation | Turn the radar sweep on or off, adjust its period, set trail duration and choose how many of the closest aircraft to rotate. |
| Filters & refresh | Include ground traffic, set altitude limits or change the feed interval. The default is five seconds. Open cards share one feed. The sweep is a visual effect. |

### Upgrade from 0.1.0

Back up the data volume and note the current host port. Download `0.1.1`. Stop the old instance before starting the new one with the **same volume at `/data` and the same host port**. Keep the volume if CUBE asks whether to delete data. Check the version on the management page, your saved centre and the existing CAST panel. If rollback is necessary, stop the new instance and run `0.1.0` with the backup and original mapping.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| A pin appears but the radar still uses the old area | Check for **Unsaved**. Click **Confirm and save**. On 0.1.0, scroll below **Filters & refresh** to **Save settings**. |
| No aircraft nearby | The query succeeded. Try a larger radius near a busy airport and clear altitude filters. Ground traffic is off by default. |
| Feed offline or stale data | Check the gateway's outbound network access to `opendata.adsb.fi` and the age indicator. Old targets expire. Map access and flight data use different services. |
| The card is blank or keeps loading | Open the add-on URL on the actual display. Check the host port, LAN access and whether the browser blocks HTTP content inside an HTTPS page. |
| Sync reports an address or size conflict | Check the existing card, registered URL and supported CUBE sizes. Restore the original address if possible. Sync will not overwrite a conflicting card. Record panel positions before changing a registration. |
| Settings vanish after restart | Check that the same writable host volume is mounted at `/data`. Avoid running two instances against one volume. |

### Privacy and compatibility

The volume holds the centre, preferences, CUBE authorization and card registration. Keep the volume and backups private. Short flight trails stay in memory. [adsb.fi](https://adsb.fi/) receives the saved coordinates and query distance. Airport lookup uses a local index. Place searches may send text to [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api). Avoid private street addresses. The browser requests map tiles from [OpenStreetMap](https://www.openstreetmap.org/copyright). See [data sources and credits](CREDITS.md).

The Web and CAST integration was tested with a CUBE OS 2.15.0 VM and a service on the same LAN. Version 0.1.1 was checked separately in Linux containers and Chrome with simulated flights. A full upgrade inside CUBE and physical display testing remain unverified.

[Report a problem](https://github.com/freezingzz/ewelink-cube-addon-plane-radar/issues) with the CUBE version, image tag, architecture, steps and expected result. Redact locations, credentials and private addresses.

---

## 简体中文

飞行雷达是一款 eWeLink CUBE 社区插件。把它放在客厅的 CAST 平板上，就能看到附近有哪些飞机、哪架离你最近、正飞往哪个方向。航班来自 [adsb.fi](https://adsb.fi/) 的公共数据源。安装时不用准备无线电接收器、申请 API 密钥或敲命令。

<p>
  <img src="docs/images/6x4-zh.png" width="54%" alt="6×4 横版雷达显示八架模拟飞机和最近三架的列表">
  <img src="docs/images/4x4-zh.png" width="35%" alt="4×4 方形雷达显示同样的八架模拟飞机，突出其中一架">
</p>

*图中使用模拟数据。两种 CAST 尺寸都画出范围内符合筛选条件的全部 8 架飞机。6×4 横版同时列出最近 3 架，4×4 方形版一次显示 1 架，默认每 6 秒在最近 3 架之间轮播。*

绿色飞机对应高亮的航班详情。可以读到呼号、机型、高度、地速、方向，以及飞机到雷达中心的水平距离。方向优先显示地面航迹角，缺失时尝试机头朝向。数据源缺少的字段显示短线。呼号和机票上的航班号可能不同。

**安装前准备**

- 准备一台支持 Docker / Add-on 和自定义卡片的 CUBE 网关，以及同一局域网内的浏览器。需要能登录网关控制台，插件要能联网获取航班。
- **只在可信局域网使用。** 管理页无需另设密码，能访问端口的设备均能查看和修改位置与设置。请勿将该端口开放到公网。
- 按 [adsb.fi 使用条件](https://github.com/adsbfi/opendata)，航班数据仅供个人非商业使用。覆盖范围和时效受接收条件影响，仅供兴趣展示，切勿用于导航或安全决策。
- 已安装旧版可直接看[从 0.1.0 升级](#从-010-升级)。

### 在 CUBE 安装

在 CUBE 的 **Docker / Add-on（插件）** 中搜索 `byteandscrew/ewelink-cube-addon-plane-radar`。选择 **`0.1.1`** 下载本版，或选择 **`latest`** 下载当前稳定版。支持 Linux ARM64 和 AMD64。

首次安装到「插件 → 卷 → 创建卷」新建专用的可写卷 `plane-radar-data`。升级时选回原来的飞行雷达卷。回到下载好的镜像，点「运行」，展开「可选配置」。

| 界面项目 | 左侧或单项 | 右侧 |
| --- | --- | --- |
| 网络类型 | 选 `bridge` | — |
| 端口（TCP） | 主机端口号填 `3096` | Add-on 端口号填 `3096` |
| 卷 | 主机卷选 `plane-radar-data` | Add-on卷填 `/data` |
| 显示高级设置 | 保持关闭，无需额外环境变量或特权 | — |

端口和卷各填一行，不用再点「＋」。端口框只填数字。主机卷的名字可以自定，右侧容器内路径固定填 `/data`。

点「运行」，用同一局域网的浏览器打开 `http://<CUBE-IP>:3096/`，把 `<CUBE-IP>` 替换成网关的局域网 IP。能看到管理页和 **Plane Radar · v0.1.1** 就说明服务已启动。

如果 `3096` 被其他服务占用，**只改左侧主机端口号**，例如改用空闲的 `13096`。管理页和 CAST 访问插件的地址也要跟着换端口。网关控制台地址保持不变。

### 选择雷达中心并保存

1. 展开「雷达中心」，输入机场代码，例如 `PVG`，点「搜索」，在结果中选上海浦东国际机场。第一次可以保留默认的 **15 km** 半径。也可以搜索城市，点「地图选点」或拖动蓝点微调。
2. 地图打不开时，展开「手动输入坐标」，粘贴 `31.1434, 121.805`，点「采用」。这是浦东机场的示例坐标。换成自己的地点时，用 WGS84 十进制度，先纬度后经度。「使用当前位置」只在浏览器支持安全定位的环境下出现，普通局域网 HTTP 页面可能没有该按钮。
3. **「待保存」表示已选中，尚未生效。** 点击选点区域的「确认并保存」，也可以在「飞机筛选与刷新」下方点「保存设置」。两个按钮都会保存当前全部偏好。雷达只保留一个地点，新地点会替换所有屏幕使用的原地点。
4. 看到「已保存」后，预览应显示航班或「附近暂无飞机」。刷新管理页，再展开「雷达中心」，确认坐标还在。完成这一步就能先看雷达，之后再连接网关。

<img src="docs/images/centre-zh.png" width="560" alt="浦东机场示例坐标处于待保存状态，点确认并保存即可生效">

### 添加到 CUBE 首页和 CAST

另开一个标签页登录 CUBE 控制台。在插件管理页展开「连接 CUBE」。假设网关 IP 为 `192.168.1.10` 且使用默认端口，请把示例 IP 换成你的网关 IP。

| 字段 | 示例 | 核对方法 |
| --- | --- | --- |
| 网关地址 | `http://192.168.1.10` | 能打开 CUBE 控制台。保留实际的协议和端口，去掉后面的页面路径。 |
| CAST 能访问的插件地址 | `http://192.168.1.10:3096` | 在播放用的平板上能打开飞行雷达。这里用主机端口，不能填 `localhost` 或容器内部地址。 |

1. 点「申请授权」，到 CUBE 控制台确认对应请求。有些版本的弹窗只显示「获取网关接口调用凭证」，建议一次只发起一项申请。确认后回到插件，**再点一次「申请授权」**，然后点「同步卡片」。
2. 在 CUBE「自定义卡片」中找到 **Plane Radar**，首次同步后如未出现请刷新。添加到首页后，**2×1** 卡片预览最近一架飞机。点「设置」进入卡内表单，修改后点「保存设置」，再点「返回雷达」。
3. 在 CAST 编辑器的「自定义卡片」中添加 **Plane Radar**，用卡片右下角的尺寸按钮选择 **6×4** 或 **4×4**。Pad 和 Phone 可以分别设置。保存后回到 CAST 列表，重新进入面板查看播放效果。
4. CAST 只用于展示。之后在 CUBE 首页卡片或完整管理页调整设置即可。切换 CAST 尺寸不会改变首页卡片的大小。

<img src="docs/images/web-zh.png" width="368" alt="CUBE 首页 2×1 卡片，右上角可进入设置，航班为模拟数据">

### 常用设置

| 设置区 | 可以做什么 |
| --- | --- |
| 雷达中心 | 在 5 至 100 km 之间选择半径。管理页的「范围内飞机」列出全部符合条件的飞机。 |
| 显示与单位 | 选择公制、英制或航空单位。切换单位时实际覆盖范围不变。可开关呼号、距离圈、跑道和边缘提示点。圆外提示点只标方向，不计入飞机总数。 |
| 动画与轮播 | 开关雷达扫描，调整扫描周期、轨迹保留时间、轮播间隔和参与轮播的飞机数量。 |
| 飞机筛选与刷新 | 包含地面飞机、设置高度上下限、调整航班刷新间隔。默认每 5 秒更新一次，多个屏幕共享查询结果。扫描动画速度与数据刷新间隔相互独立。 |

### 从 0.1.0 升级

先备份数据卷并记下主机端口，下载 `0.1.1`。停止旧实例，再用**同一个主机卷、同一个 `/data` 挂载路径和原主机端口**启动新版。遇到是否清除数据的提示时保留原卷。核对管理页版本、已保存地点和原有 CAST 面板。需要回退时，停止新版，用原端口和升级前的卷备份启动 `0.1.0`。

### 常见问题

| 现象 | 如何处理 |
| --- | --- |
| 地图已有蓝点，预览仍显示旧范围 | 查看是否标着「待保存」。点「确认并保存」。若还在使用 0.1.0，请滚动到「飞机筛选与刷新」下方点「保存设置」。 |
| 附近暂无飞机 | 本次查询成功。可选繁忙机场、扩大半径，或清除高度筛选。默认隐藏地面飞机。 |
| 数据源不可用或数据已过期 | 查看更新时间，检查网关能否访问 `opendata.adsb.fi`。旧目标会过期清除。地图和航班由不同服务提供。 |
| 卡片空白或一直加载 | 在播放设备上直接打开插件地址。检查主机端口、局域网互通，以及浏览器是否拦截 HTTPS 页面中的 HTTP 内容。 |
| 同步提示地址或尺寸冲突 | 先核对原卡、登记地址及 CUBE 支持的尺寸。优先恢复旧地址。插件不会自动覆盖有冲突的卡片，调整登记前请记录面板位置。 |
| 重启后丢失设置 | 检查是否仍将同一可写卷挂载到 `/data`。避免两个实例同时写一个卷。 |

### 数据与兼容性

专用卷保存地点、偏好、网关授权和卡片登记，请保护好该卷及备份。短轨迹只保存在内存中。[adsb.fi](https://adsb.fi/) 会收到已保存的中心坐标及查询距离。机场索引保存在本地。地名搜索可能将关键词发给 [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api)，请勿输入私人住址。浏览器会向 [OpenStreetMap](https://www.openstreetmap.org/copyright) 请求所查看区域的地图。另见[数据来源与署名](CREDITS.md)。

Web 与 CAST 曾在 CUBE OS 2.15.0 虚拟机和同一局域网的插件服务之间联调。0.1.1 单独进行了 Linux 容器测试和 Chrome 模拟航班验证。本版尚未在 CUBE 内完成整套升级验证，也未复测实体屏幕。

[反馈问题](https://github.com/freezingzz/ewelink-cube-addon-plane-radar/issues)时请提供 CUBE 版本、镜像标签、架构、操作步骤和预期结果。截图、日志中请隐藏位置、凭证和私人地址。

---

## Development / 本地开发

For a local demo with eight simulated aircraft, install Node.js 22+ and npm. Run these commands in the repository root. Open `http://127.0.0.1:3097/` and save a location. The demo uses a separate data folder and does not request live flights.

本地演示需要 Node.js 22 或更高版本和 npm。在仓库根目录运行下列命令，打开 `http://127.0.0.1:3097/` 并保存地点。演示使用独立目录，生成 8 架模拟飞机，不查询真实航班。

```sh
npm ci --ignore-scripts
npm test
PORT=3097 node test/demo.js
```

For live data, run `npm start` and open `http://127.0.0.1:3096/`. The local default is loopback only. Use `DATA_DIR` to override `.local/data`. Browser tests require Chrome, Python 3 and the Python Playwright package.

使用真实数据时运行 `npm start` 并打开 `http://127.0.0.1:3096/`。本地启动默认只监听本机，`DATA_DIR` 可替换 `.local/data`。浏览器测试另需 Chrome、Python 3 和 Python 版 Playwright。

```sh
python3 -m pip install playwright
npm run test:browser
```

Local Docker build and check / 本机容器构建与验证

```sh
docker build -t plane-radar:local .
docker run --rm -p 127.0.0.1:3096:3096 -v plane-radar-dev:/data plane-radar:local
```

The airport index is bundled. To rebuild it, download matching `airports.csv` and `runways.csv` from [OurAirports](https://ourairports.com/data/) and run `python3 tools/airports.py airports.csv runways.csv`. 仓库已附机场索引。如需更新，下载同一批次的两个 CSV，运行前面的 Python 命令。
