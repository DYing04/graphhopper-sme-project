/*
 *  Licensed to GraphHopper GmbH under one or more contributor
 *  license agreements. See the NOTICE file distributed with this work for
 *  additional information regarding copyright ownership.
 *
 *  GraphHopper GmbH licenses this file to you under the Apache License,
 *  Version 2.0 (the "License"); you may not use this file except in
 *  compliance with the License. You may obtain a copy of the License at
 *
 *       http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

var statusEl = document.getElementById('status');

var menu = new Vue({
    el: '#menu',
    data: {
        layer: 'raster',
        showGraph: false,
        // the user types minutes, the server needs seconds (see timeLimitSeconds)
        isochroneMinutes: 10,
        showSpt: false,
        isochronePoint: '',
        isochroneProfile: undefined,
        isochroneProfiles: [],
        loading: false
    },
    methods: {
        changeLayer: function (event) {
            this.showGraph = false;
            setGHMvtVisible(map, false);
            removeIsoLayers();
            setLayer(map, event.target.id);
        },
        toggleGHMvt: function (event) {
            setGHMvtVisible(map, event.target.checked);
        },
        // vehicle, time or SPT changed: redraw, but only if there is already a start point
        updateIfPoint: function () {
            if (this.isochronePoint.trim())
                this.updateIsochrone();
        },
        updateIsochrone: function () {
            var point = parsePoint(this.isochronePoint);
            if (!point) {
                GHDemo.showError(statusEl, 'Enter the start point as latitude, longitude, for example 43.7384, 7.4246. Or click the map.');
                return;
            }
            _updateIsochrone(point);
        }
    }
});

// "43.7384, 7.4246" -> {lat, lng}, or null if it is not a valid point
function parsePoint(text) {
    var parts = (text || '').split(',').map(item => item.trim());
    if (parts.length !== 2 || parts[0] === '' || parts[1] === '')
        return null;
    var lat = Number(parts[0]);
    var lng = Number(parts[1]);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
        return null;
    return { lat: lat, lng: lng };
}

// minutes from the form -> seconds for the server, or null if the time is not valid
function timeLimitSeconds() {
    var minutes = Number(menu.isochroneMinutes);
    if (!isFinite(minutes) || minutes <= 0)
        return null;
    return Math.round(minutes * 60);
}

// [minLon, minLat, maxLon, maxLat] of the map data, from /info. The server does not reject points
// outside it: it silently snaps them to the nearest road inside, so the page has to check.
var mapBbox;

function isInsideMap(lngLat) {
    return !mapBbox || (lngLat.lng >= mapBbox[0] && lngLat.lat >= mapBbox[1] &&
        lngLat.lng <= mapBbox[2] && lngLat.lat <= mapBbox[3]);
}

// turn a GraphHopper error into a sentence a user understands
function describeError(e) {
    var message = (e && e.message) || '';
    if (/out of bounds/i.test(message))
        return 'This point is outside the area this server has map data for. Pick a point inside the grey box on the map.';
    if (/cannot find point|could not find point|not found/i.test(message))
        return 'No road was found near this point. Pick a point closer to a road.';
    return 'Could not calculate the area. ' + message;
}

var mapTilerKey = 'ADD_YOUR_KEY_HERE';
var rasterStyle = {
    'version': 8,
    'sources': {
        'raster-tiles-source': {
            'type': 'raster',
            'tiles': [
                'https://a.tile.openstreetmap.de/{z}/{x}/{y}.png',
                'https://b.tile.openstreetmap.de/{z}/{x}/{y}.png',
                'https://c.tile.openstreetmap.de/{z}/{x}/{y}.png'
            ]
        }
    },
    'layers': [
        {
            'id': 'raster-tiles',
            'type': 'raster',
            'source': 'raster-tiles-source'
        }
    ]
};
var vectorStyle = 'https://api.maptiler.com/maps/basic/style.json?key=' + mapTilerKey;

GHDemo.showLoading(statusEl, 'Loading the map…');
GHDemo.fetchJson('/info')
    .then(json => {
        _updateProfiles(json.profiles);
        mapBbox = json.bbox;
        _drawMap(json.bbox);
        GHDemo.clearStatus(statusEl);
    })
    .catch(e => GHDemo.showError(statusEl, 'Could not load the map data from the server. ' + e.message));

function _updateProfiles(profiles) {
    menu.isochroneProfiles = profiles.map(p => p.name)
    menu.isochroneProfile = menu.isochroneProfiles[0]
}
// the mapbox map object used in various places here
var map;

function _drawMap(bbox) {
    map = new mapboxgl.Map({
        container: 'map',
        style: rasterStyle,
    });
    map.fitBounds([
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]]
    ], {
        animate: false,
        padding: 50
    });
    map.on('style.load', function addGHMvt() {
        // add GraphHopper vector tiles of road network. this is also called when we change the style
        map.addSource('gh-mvt', {
            type: 'vector',
            tiles: [GHDemo.serverUrl('/mvt/{z}/{x}/{y}.mvt')]
        });
        var boundsPolygon = [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[2], bbox[3]], [bbox[0], bbox[3]], [bbox[0], bbox[1]]];
        map.addLayer({
            'id': 'gh-bounds',
            'type': 'line',
            'source': {
                'type': 'geojson',
                'data': {
                    'type': 'Feature',
                    'geometry': {
                        'type': 'Polygon',
                        'coordinates': [boundsPolygon]
                    }
                }
            },
            'layout': {},
            'paint': {
                'line-color': 'grey',
                'line-width': 1.5
            }
        }, getFirstSymbolLayer(map));
        map.addLayer({
            'id': 'gh',
            'type': 'line',
            'source': 'gh-mvt',
            'source-layer': 'roads',
            'paint': {
                'line-color': [
                    'match',
                    ['get', 'road_class'],
                    'motorway', 'red',
                    'primary', 'orange',
                    'trunk', 'orange',
                    'secondary', 'yellow',
                    /*other*/ 'grey'
                ]
            },
            'layout': {
                'visibility': 'none'
            }
            // we make sure the map labels stay on top
        }, getFirstSymbolLayer(map));
    });
    map.on('error', function (e) {
        // the vector style needs a MapTiler key; without one, say so instead of showing a blank map
        if (menu.layer === 'vector')
            GHDemo.showError(statusEl, 'The vector map style needs a MapTiler key, which this server does not have. Choose Raster instead.');
    });
    map.on('click', function (e) {
        _updateIsochrone(e.lngLat);
    });
}

function _updateIsochrone(lngLat) {
    menu.isochronePoint = lngLat.lat.toFixed(6) + ", " + lngLat.lng.toFixed(6);
    if (!map) {
        GHDemo.showError(statusEl, 'The map is still loading. Try again in a moment.');
        return;
    }
    if (!isInsideMap(lngLat)) {
        removeIsoLayers();
        GHDemo.showError(statusEl, 'This point is outside the area this server has map data for. Pick a point inside the grey box on the map.');
        return;
    }
    var seconds = timeLimitSeconds();
    if (seconds === null) {
        GHDemo.showError(statusEl, 'Enter a travel time of at least 1 minute.');
        return;
    }
    if (menu.showSpt)
        fetchAndDrawSPT(lngLat, seconds);
    else
        fetchAndDrawIsoline(lngLat, seconds);
}

function startLoading(text) {
    menu.loading = true;
    GHDemo.showLoading(statusEl, text);
}

function stopLoading() {
    menu.loading = false;
}

function fetchAndDrawSPT(point, seconds) {
    // fetch the shortest path tree as CSV and draw every road reached
    var profile = menu.isochroneProfile;
    var url = "/spt?profile=" + encodeURIComponent(profile) + "&point=" + point.lat + "," + point.lng +
        "&columns=prev_longitude,prev_latitude,longitude,latitude,distance,time&time_limit=" + seconds;
    startLoading('Calculating every road you can reach…');
    GHDemo.fetchChecked(url)
        .then(response => response.text())
        .then(csv => {
            var counter = 0;
            var coordinates = [];
            Papa.parse(csv, {
                step: function (results) {
                    var d = results.data;
                    // skip the first line (column names) and the second (root node)
                    if (counter > 1 && d.length >= 4)
                        coordinates.push([[parseFloat(d[0]), parseFloat(d[1])], [parseFloat(d[2]), parseFloat(d[3])]]);
                    counter++;
                }
            });
            var geojson = {
                'type': 'FeatureCollection',
                'features': [
                    {
                        'type': 'Feature',
                        'geometry': {
                            'type': 'MultiLineString',
                            'coordinates': coordinates
                        }
                    }
                ]
            };
            drawIsoLayer(geojson);
            stopLoading();
            GHDemo.showInfo(statusEl, coordinates.length + ' road pieces reached within ' + menu.isochroneMinutes + ' minutes by ' + profile + '.');
        })
        .catch(e => {
            stopLoading();
            removeIsoLayers();
            GHDemo.showError(statusEl, describeError(e));
        });
}

function fetchAndDrawIsoline(point, seconds) {
    var profile = menu.isochroneProfile;
    startLoading('Calculating the area…');
    GHDemo.fetchJson("/isochrone?profile=" + encodeURIComponent(profile) + "&point=" + point.lat + "," + point.lng + "&time_limit=" + seconds + (profile === "pt" ? "&pt.earliest_departure_time=" + new Date().toISOString() : ""))
        .then(data => {
            // since we do not use the buckets parameter there is always just one polygon
            drawIsoLayer(data.polygons[0]);
            stopLoading();
            GHDemo.showInfo(statusEl, 'The blue line shows where you can get to within ' + menu.isochroneMinutes + ' minutes by ' + profile + '.');
        })
        .catch(e => {
            stopLoading();
            removeIsoLayers();
            GHDemo.showError(statusEl, describeError(e));
        });
}

function drawIsoLayer(geojson) {
    removeIsoLayers();
    var source = map.getSource('isochrone');
    if (!source) {
        map.addSource('isochrone', {
            'type': 'geojson',
            'data': geojson
        });
    } else {
        source.setData(geojson);
    }
    map.addLayer({
        'id': 'isochrone-layer',
        'type': 'line',
        'source': 'isochrone',
        'paint': {
            'line-color': '#0000e1',
            'line-width': 2
        }
    }, getFirstSymbolLayer(map));
}

function removeIsoLayers() {
    if (map && map.getLayer('isochrone-layer')) {
        map.removeLayer('isochrone-layer');
    }
}

function setLayer(map, layerId) {
    GHDemo.clearStatus(statusEl);
    // diff: false makes mapbox load the style from scratch, so 'style.load' fires and the
    // map-area box and road network layer are added again
    if (layerId == 'vector') {
        map.setStyle(vectorStyle, { diff: false });
    } else if (layerId == 'raster') {
        map.setStyle(rasterStyle, { diff: false });
    }
}

function setGHMvtVisible(map, visible) {
    if (!map || !map.getLayer('gh'))
        return;
    if (visible) {
        map.setLayoutProperty('gh', 'visibility', 'visible');
    } else {
        map.setLayoutProperty('gh', 'visibility', 'none');
    }
}

function getFirstSymbolLayer(map) {
    var layers = map.getStyle().layers;
    // Find the index of the first symbol layer in the map style
    for (var i = 0; i < layers.length; i++) {
        if (layers[i].type === 'symbol') {
            return layers[i].id;
        }
    }
}
