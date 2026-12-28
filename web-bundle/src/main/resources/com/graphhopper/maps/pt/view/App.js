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

import Sidebar from "./sidebar/Sidebar.js";
import Map from "./map/Map.js";
import {CreateQuery, ParseQuery, TimeOption} from "../data/Query.js";
import Path from "../data/Path.js";

// Turns a GraphHopper error into a sentence a user understands.
const describeError = error => {
    const message = (error && error.message) || "";
    if (/cannot find point|out of bounds/i.test(message))
        return "No road was found near one of your points. Pick a point closer to a road, inside the area this server has map data for.";
    return "Could not plan the trip. " + message;
};

export default class App extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            info: null,
            infoError: null,
            from: null,
            to: null,
            departureDateTime: new moment(),
            accessProfile: "foot",
            betaAccessTime: 1.0,
            egressProfile: "foot",
            rangeQuery: false,
            betaEgressTime: 1.0,
            rangeQueryDuration: "PT120M",
            limitStreetTime: "PT30M",
            ignoreTransfers: false,
            timeOption: TimeOption.DEPARTURE,
            routes: {
                query: null,
                isFetching: false
            }
        };
        ParseQuery(this.state, new URL(window.location).searchParams);
        // when the next search ends, scroll the panel to its result (on a phone it is below the form)
        this._scrollToResult = true;
        this.resultRef = React.createRef();
    }

    componentDidMount() {
        GHDemo.fetchJson("/info")
            .then(info => this.setState({info: info}))
            .catch(error => this.setState({infoError: error.message}));
    }

    // The server only offers the "pt" profile when it was started with timetable (GTFS) data.
    _hasTimetable() {
        return this.state.info.profiles.some(profile => profile.name === "pt");
    }

    componentDidUpdate(prevProps, prevState) {
        if (this.state.info !== null && this._hasTimetable()) { // Maybe better: Create a wrapper component that only renders this one when info is ready
            if (this.state.from !== null && this.state.to !== null) { // The only ways our state would not correspond to a valid query
                let query = CreateQuery(new URL("/route", window.location), this.state);
                let appQuery = CreateQuery(window.location, this.state);
                if (this.state.routes.query !== query) {
                    // What we are currently seeing or fetching is not want we want to see.
                    // So we make a request.
                    console.log(query);
                    this.setState({
                        routes: {
                            query: query,
                            isFetching: true
                        }
                    });
                    // By the time a reply or an error arrives, the user may have asked for something else
                    const isOutdated = state => state.routes.query !== query;
                    GHDemo.fetchJson(query)
                        .then(ghResponse => {
                            console.log(ghResponse);
                            const paths = ghResponse.paths.map(path => new Path(path));
                            this.setState(prevState => {
                                if (isOutdated(prevState)) return null;
                                const selectedPath = this._selectPathOnReceive(paths);
                                return {
                                    routes: {
                                        query: query,
                                        paths: paths,
                                        isLastQuerySuccess: true,
                                        isFetching: false,
                                        selectedRouteIndex: selectedPath
                                    }
                                };
                            });
                        })
                        .catch(error => this.setState(prevState => isOutdated(prevState) ? null : {
                            routes: {
                                query: query,
                                isFetching: false,
                                isLastQuerySuccess: false,
                                error: describeError(error)
                            }
                        }));
                    window.history.replaceState({
                        name: "last state"
                    }, "", appQuery);
                }
            } else if (this.state.routes.query !== null) {
                // A point was cleared, so the old trips no longer answer the question.
                this.setState({
                    routes: {
                        query: null,
                        isFetching: false
                    }
                });
            }
        }
        const status = this._getStatus();
        if (this._scrollToResult && status.kind && status.kind !== "loading") {
            this._scrollToResult = false;
            this.resultRef.current.scrollIntoView();
        }
    }

    // What the status line says: {kind: "loading" | "error" | "info" | "", text}
    _getStatus() {
        const {info, infoError, routes} = this.state;
        if (infoError !== null) return {
            kind: "error",
            text: "Could not load the map data from the server. " + infoError
        };
        if (info === null) return {
            kind: "loading",
            text: "Loading the map\u2026"
        };
        if (!this._hasTimetable()) return {
            kind: "error",
            text: "This server has no timetable data, so it cannot plan public transport trips. "
                + "Whoever runs the server can add it with the gtfs.file setting."
        };
        if (routes.isFetching) return {
            kind: "loading",
            text: "Looking for trips\u2026"
        };
        if (routes.error) return {
            kind: "error",
            text: routes.error
        };
        if (!routes.paths) return {
            kind: "",
            text: ""
        };
        if (routes.paths.length === 0) return {
            kind: "error",
            text: "No trips found for this date and time. The timetable may not cover this date, so try another one. "
                + "You can also allow a longer walk under More options."
        };
        if (routes.paths.every(path => path.isWalkOnly)) return {
            kind: "info",
            text: "Only a walking trip was found. If you expected a bus or train, try another date or time, "
                + "because the timetable may not cover this one."
        };
        return {
            kind: "info",
            text: routes.paths.length === 1 ? "1 trip found." : routes.paths.length + " trips found."
        };
    }

    _onSearchSubmit() {
        this._scrollToResult = true;
        if (this.state.from === null || this.state.to === null) {
            this.setState({
                routes: {
                    query: null,
                    isFetching: false,
                    error: "Enter both points as latitude, longitude, for example 36.9157, -116.7517. Or click the map."
                }
            });
        } else {
            this.forceUpdate(); // the search may have run already, then only scroll to its result
        }
    }

    _onMapChange(change) {
        this._scrollToResult = true;
        this.setState(change);
    }

    _selectPathOnReceive(paths) {
        for (let i = 0; i < paths.length; i++) {
            let path = paths[i];
            if (path.isPossible) {
                path.isSelected = true;
                return i;
            }
        }
        return -1;
    }

    render() {
        const status = this._getStatus();
        return React.createElement("div", {
            className: "appWrapper"
        }, React.createElement("main", {
            className: "gh-panel"
        }, React.createElement(Sidebar, {
            status: status,
            resultRef: this.resultRef,
            routes: this.state.routes,
            search: this.state,
            onSearchChange: e => this.setState(e),
            onSearchSubmit: () => this._onSearchSubmit(),
            onSelectIndex: i => this.setState(prevState => ({routes: this._selectRoute(prevState.routes, i)}))
        })), React.createElement("div", {
            className: "map",
            role: "region",
            "aria-label": "Map. Click it to set the start point and the destination, or drag the markers."
        }, this.state.info !== null ? React.createElement(Map, {
            info: this.state.info,
            routes: this.state.routes,
            from: this.state.from,
            to: this.state.to,
            onSubmit: e => this._onMapChange(e)
        }) : null));
    }

    _selectRoute(oldState, newSelectedRouteIndex) {
        if (oldState.selectedRouteIndex >= 0) oldState.paths[oldState.selectedRouteIndex].isSelected = false;
        oldState.paths[newSelectedRouteIndex].isSelected = true;
        oldState.selectedRouteIndex = newSelectedRouteIndex;
        return oldState;
    }

}
