#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p macos/.build
swiftc macos/Sources/FlexworkMenuBar/ServerAddress.swift \
    macos/Sources/FlexworkMenuBar/Models.swift \
    macos/Tests/FlexworkMenuBarTests/ServerAddressTests.swift \
    -o macos/.build/server-address-tests
macos/.build/server-address-tests

swiftc macos/Sources/FlexworkMenuBar/WeekDate.swift \
    macos/Tests/FlexworkMenuBarTests/WeekDateTests.swift \
    -o macos/.build/week-date-tests
macos/.build/week-date-tests
