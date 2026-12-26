import {Checkbox, DateInput, NumberInput, Select, TextInput, TimeInput} from "../components/Inputs.js";
import {TimeOption} from "../../data/Query.js";

export default (({
                     search,
                     onSearchChange,
                     onSubmit
                 }) => {
    return React.createElement(SearchInput, {
        search: search,
        onSearchChange: onSearchChange,
        onSubmit: onSubmit
    });
});
const SearchActionType = {
    FROM: "from",
    TO: "to",
    DEPARTURE_TIME: "departureTime",
    DEPARTURE_DATE: "departureDate",
    TIME_OPTION: "timeOption",
};

class SearchInput extends React.Component {
    constructor(props) {
        super(props);
        this.onChange = this.onChange.bind(this);
        this.handleInputChange = this.handleInputChange.bind(this);
        this.handleNumberChange = this.handleNumberChange.bind(this);
        this.handleMinutesChange = this.handleMinutesChange.bind(this);
        this.state = {
            isShowingOptions: false
        };
    }

    render() {
        const search = this.props.search;
        const isRangeQuery = String(search.rangeQuery) === "true"; // a string if it comes from the page address
        return React.createElement("form", {
            className: "searchInput",
            noValidate: true,
            onSubmit: e => {
                e.preventDefault();
                this.props.onSubmit();
            }
        }, React.createElement(TextInput, {
            value: this.formatPoint(search.from),
            label: "From (latitude, longitude)",
            placeholder: "for example 36.9157, -116.7517",
            actionType: SearchActionType.FROM,
            onChange: this.onChange
        }), React.createElement(TextInput, {
            value: this.formatPoint(search.to),
            label: "To (latitude, longitude)",
            placeholder: "for example 36.8684, -116.7846",
            actionType: SearchActionType.TO,
            onChange: this.onChange
        }), React.createElement(Select, {
            value: search.timeOption,
            label: "Plan by",
            options: [{
                value: TimeOption.DEPARTURE,
                label: "Departure time"
            }, {
                value: TimeOption.ARRIVAL,
                label: "Arrival time"
            }],
            onChange: this.onChange,
            actionType: SearchActionType.TIME_OPTION
        }), React.createElement("div", {
            className: "timeSelect"
        }, React.createElement(TimeInput, {
            value: search.departureDateTime.format("HH:mm"),
            label: "Time",
            onChange: this.onChange,
            actionType: SearchActionType.DEPARTURE_TIME
        }), React.createElement(DateInput, {
            value: search.departureDateTime.format("YYYY-MM-DD"),
            label: "Date",
            onChange: this.onChange,
            actionType: SearchActionType.DEPARTURE_DATE
        })), React.createElement("p", {
            className: "gh-hint"
        }, "All times are in your device's time zone."), React.createElement("button", {
            type: "button",
            className: "gh-button optionsButton",
            "aria-expanded": this.state.isShowingOptions,
            onClick: e => this.setState(prevState => ({
                isShowingOptions: !prevState.isShowingOptions
            }))
        }, this.state.isShowingOptions ? "Fewer options" : "More options"), this.state.isShowingOptions ? React.createElement(
            "div",
            null,
            React.createElement(Select, {
                value: search.accessProfile,
                label: "How to get to the first stop",
                options: this.accessEgressProfileOptions(),
                onChange: this.handleInputChange,
                actionType: "accessProfile"
            }),
            React.createElement(NumberInput, {
                value: search.betaAccessTime,
                label: "Avoid a long way to the first stop (1 = normal, higher = avoid more)",
                min: 0,
                step: "any",
                onChange: this.handleNumberChange,
                actionType: "betaAccessTime"
            }),
            React.createElement(Select, {
                value: search.egressProfile,
                label: "How to get from the last stop",
                options: this.accessEgressProfileOptions(),
                onChange: this.handleInputChange,
                actionType: "egressProfile"
            }),
            React.createElement(NumberInput, {
                value: search.betaEgressTime,
                label: "Avoid a long way from the last stop (1 = normal, higher = avoid more)",
                min: 0,
                step: "any",
                onChange: this.handleNumberChange,
                actionType: "betaEgressTime"
            }),
            React.createElement(NumberInput, {
                value: this.toMinutes(search.limitStreetTime),
                label: "Longest time to and from stops (minutes)",
                min: 1,
                onChange: this.handleMinutesChange,
                actionType: "limitStreetTime"
            }),
            React.createElement(Select, {
                value: search.ignoreTransfers,
                label: "Trips to show",
                options: [{
                    value: "false",
                    label: "Fastest or fewer transfers"
                }, {
                    value: "true",
                    label: "Only the fastest"
                }],
                onChange: this.handleInputChange,
                actionType: "ignoreTransfers"
            }),
            React.createElement(Checkbox, {
                checked: isRangeQuery,
                label: "Show all departures in a time range",
                onChange: this.handleInputChange,
                actionType: "rangeQuery"
            }),
            React.createElement(NumberInput, {
                value: this.toMinutes(search.rangeQueryDuration),
                label: "Time range (minutes)",
                min: 1,
                disabled: !isRangeQuery, // the server ignores it otherwise
                onChange: this.handleMinutesChange,
                actionType: "rangeQueryDuration"
            })
        ) : "", React.createElement("button", {
            type: "submit",
            className: "gh-button gh-button--primary"
        }, "Find trips"));
    }

    accessEgressProfileOptions() {
        return this.props.search.info.profiles
            .filter(function (profile) {
                return profile.name != "pt";
            })
            .map(function (profile) {
                return {
                    value: profile.name,
                    label: profile.name
                }
            });
    }

    handleInputChange(action) {
        this.props.onSearchChange({[action.type]: action.value})
    }

    handleNumberChange(action) {
        if (action.value === "" || !(Number(action.value) >= 0)) return "Enter a number, 0 or higher.";
        this.handleInputChange(action);
    }

    // The boxes show minutes, the server and the page address use ISO durations like PT30M.
    handleMinutesChange(action) {
        const minutes = Number(action.value);
        if (!Number.isInteger(minutes) || minutes < 1) return "Enter whole minutes, 1 or more.";
        this.handleInputChange({
            type: action.type,
            value: "PT" + minutes + "M"
        });
    }

    toMinutes(isoDuration) {
        return moment.duration(isoDuration).asMinutes();
    }

    onChange(action) {
        switch (action.type) {
            case SearchActionType.FROM:
                return this.changePoint("from", action.value);

            case SearchActionType.TO:
                return this.changePoint("to", action.value);

            case SearchActionType.DEPARTURE_TIME:
                let departure1 = moment(action.value, "HH:mm");

                if (departure1.isValid()) {
                    this.props.onSearchChange({
                        departureDateTime: this.props.search.departureDateTime.clone().set({
                            hour: departure1.hour(),
                            minute: departure1.minute()
                        })
                    });
                    break;
                }

                return false;

            case SearchActionType.DEPARTURE_DATE:
                let departure2 = moment(action.value, "YYYY-MM-DD");

                // while typing 2007 the box also reports the years 2, 20 and 200
                if (departure2.isValid() && departure2.year() >= 1900) {
                    departure2.hour(this.props.search.departureDateTime.hour());
                    departure2.minute(this.props.search.departureDateTime.minute());
                    this.props.onSearchChange({
                        departureDateTime: departure2
                    });
                    break;
                }

                return false;

            case SearchActionType.TIME_OPTION:
                this.props.onSearchChange({
                    timeOption: parseInt(action.value)
                });
                break;

            default:
                break;
        }
    }

    formatPoint(point) {
        // 6 decimals are about 10 cm
        return point === null ? "" : [point.lat, point.lng].map(value => Number(value.toFixed(6))).join(", ");
    }

    // Returns an error text if the value is not a point.
    changePoint(key, text) {
        const point = this.createFromString(text);
        this.props.onSearchChange({[key]: point});
        if (point === null && text.trim() !== "") return "Enter latitude, longitude, for example 36.9157, -116.7517.";
    }

    createFromString(coord) {
        const parts = coord.split(",").map(part => part.trim());
        if (parts.length !== 2 || parts.includes("")) return null;
        const [lat, lng] = parts.map(Number);
        // written so that NaN fails too
        if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
        return new mapboxgl.LngLat(lng, lat);
    }

}
