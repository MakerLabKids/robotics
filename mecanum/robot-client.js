// The robot link client: the first script on every robot page that connects to the robot
// (Sticks, Blockly, Tune, Programming with IR Remote). See mecanum/robot-host.js.
//
// Inside the shell (mecanum/robot.html): navigator.serial and navigator.bluetooth on this
// page become stand-ins for the shell's, so the port or device the page connects to
// belongs to the shell and stays connected when this page goes. window.mlkShell tells the
// page it is in the shell; mlkShell.adopt({ usb: fn, ble: fn }) runs the page's own connect
// function for the link the shell already has (no list pops up, the robot does not reset).
//
// Opened on its own (a bookmark, a QR code, a link from a page outside the shell): the page
// moves into the shell at once, so the link it makes will survive going to the next page.
// Not for a browser driven by a test (navigator.webdriver), or with ?shell=0 in the address.
(function () {
  "use strict";
  var host = null;
  try {
    if (window.parent !== window && window.parent.mlkRobotHost) {
      host = window.parent.mlkRobotHost;
    }
  } catch (error) {
    host = null;     // a frame from somewhere else: act alone
  }
  if (!host) {
    if (window.parent === window && !navigator.webdriver && !/[?&]shell=0(&|$)/.test(location.search)) {
      location.replace("/mecanum/robot#" + location.pathname + location.search + location.hash);
    }
    return;
  }

  var doc = document;
  var cleanups = [];   // what to undo on the parent's objects when this page goes
  window.addEventListener("pagehide", function () {
    cleanups.splice(0).forEach(function (undo) {
      try { undo(); } catch (error) { /* already gone */ }
    });
  });
  function listen(target, type, fn) {
    target.addEventListener(type, fn);
    cleanups.push(function () { target.removeEventListener(type, fn); });
  }
  // bytes from the parent window, as this page's own (instanceof and friends keep working)
  function localBytes(bytes) {
    var copy = new Uint8Array(bytes.byteLength);
    copy.set(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength));
    return copy;
  }

  window.mlkShell = {
    kind: function () { return host.kind(); },
    name: function () { return host.name(); },
    adopt: function (handlers) {
      var kind = host.kind();
      if (kind && handlers && typeof handlers[kind] === "function") {
        handlers[kind]();
        return kind;
      }
      return "";
    }
  };

  // ---- serial: a port that reads and writes through the shell ----
  function wrapPort(real) {
    var readable = null, writable = null, stopReading = null;
    var port = {
      open: function (options) { return host.openPort(real, options); },
      close: function () {
        if (stopReading) { stopReading(); }
        return host.closePort(real);
      },
      getInfo: function () { return real.getInfo ? real.getInfo() : {}; },
      addEventListener: function (type, fn) {
        if (type === "disconnect") {
          cleanups.push(host.onPortLost(doc, fn));
        }
      },
      removeEventListener: function () {}
    };
    Object.defineProperty(port, "readable", { get: function () {
      if (!host.portOpen(real)) {
        return null;
      }
      if (!readable) {
        readable = new ReadableStream({
          start: function (controller) {
            stopReading = host.listen(doc, function (bytes) {
              controller.enqueue(localBytes(bytes));
            }, function (error) {
              try {
                if (error) { controller.error(new Error(error.message || String(error))); } else { controller.close(); }
              } catch (ignored) { /* already closed */ }
            });
            cleanups.push(stopReading);
          },
          cancel: function () { if (stopReading) { stopReading(); } }
        });
      }
      return readable;
    } });
    Object.defineProperty(port, "writable", { get: function () {
      if (!host.portOpen(real)) {
        return null;
      }
      if (!writable) {
        writable = new WritableStream({ write: function (chunk) { return host.write(chunk); } });
      }
      return writable;
    } });
    return port;
  }

  if (host.hasSerial) {
    Object.defineProperty(navigator, "serial", { configurable: true, value: {
      requestPort: function (options) { return host.requestPort(options).then(wrapPort); },
      getPorts: function () { return Promise.resolve([]); },
      addEventListener: function () {},
      removeEventListener: function () {}
    } });
  } else {
    Object.defineProperty(navigator, "serial", { configurable: true, value: undefined });
  }

  // ---- Bluetooth LE: the shell's device, with this page's listeners taken off when it goes ----
  function wrapCharacteristic(real) {
    var c = {
      uuid: real.uuid,
      properties: real.properties,
      get value() { return real.value ? new DataView(localBytes(real.value).buffer) : null; },
      readValue: function () { return real.readValue().then(function (v) { return new DataView(localBytes(v).buffer); }); },
      writeValue: function (bytes) { return real.writeValue(localBytes(bytes)); },
      startNotifications: function () { return real.startNotifications().then(function () { return c; }); },
      // other pages still need them: notifications stay on for the shell
      stopNotifications: function () { return Promise.resolve(c); },
      addEventListener: function (type, fn) {
        listen(real, type, function (event) {
          var value = event.target && event.target.value ? new DataView(localBytes(event.target.value).buffer) : null;
          fn({ type: event.type, target: { value: value, uuid: real.uuid }, currentTarget: c });
        });
      },
      removeEventListener: function () {}
    };
    if (real.writeValueWithResponse) {
      c.writeValueWithResponse = function (bytes) { return real.writeValueWithResponse(localBytes(bytes)); };
    }
    if (real.writeValueWithoutResponse) {
      c.writeValueWithoutResponse = function (bytes) { return real.writeValueWithoutResponse(localBytes(bytes)); };
    }
    return c;
  }
  function wrapService(real) {
    return {
      uuid: real.uuid,
      getCharacteristic: function (uuid) { return real.getCharacteristic(uuid).then(wrapCharacteristic); },
      getCharacteristics: function (uuid) {
        return (uuid === undefined ? real.getCharacteristics() : real.getCharacteristics(uuid)).then(function (list) {
          return Array.prototype.map.call(list, wrapCharacteristic);
        });
      }
    };
  }
  function wrapServer(real, device) {
    return {
      device: device,
      get connected() { return real.connected; },
      getPrimaryService: function (uuid) { return real.getPrimaryService(uuid).then(wrapService); },
      getPrimaryServices: function (uuid) {
        return (uuid === undefined ? real.getPrimaryServices() : real.getPrimaryServices(uuid)).then(function (list) {
          return Array.prototype.map.call(list, wrapService);
        });
      },
      disconnect: function () { real.disconnect(); }
    };
  }
  function wrapDevice(real) {
    var device = {
      get name() { return real.name; },
      get id() { return real.id; },
      addEventListener: function (type, fn) {
        listen(real, type, function (event) { fn({ type: event.type, target: device }); });
      },
      removeEventListener: function () {}
    };
    device.gatt = {
      device: device,
      get connected() { return real.gatt.connected; },
      connect: function () { return real.gatt.connect().then(function (server) { return wrapServer(server, device); }); },
      disconnect: function () { real.gatt.disconnect(); }
    };
    return device;
  }

  if (host.hasBluetooth) {
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: {
      requestDevice: function (options) { return host.requestDevice(options).then(wrapDevice); },
      getAvailability: function () { return host.getAvailability(); },
      addEventListener: function () {},
      removeEventListener: function () {}
    } });
  } else {
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: undefined });
  }
})();
